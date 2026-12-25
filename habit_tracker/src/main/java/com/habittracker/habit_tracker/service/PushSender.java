package com.habittracker.habit_tracker.service;

import com.habittracker.habit_tracker.entity.PushDevice;
import com.habittracker.habit_tracker.entity.ServerSetting;
import com.habittracker.habit_tracker.repository.PushDeviceRepository;
import com.habittracker.habit_tracker.repository.ServerSettingRepository;
import com.habittracker.habit_tracker.util.WebPush;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

/** Hands messages to the notification service of whichever browser someone uses. */
@Component
public class PushSender {

    private static final Logger log = LoggerFactory.getLogger(PushSender.class);
    private static final String KEYS = "push-keys";
    private static final Duration WORTH_SHOWING = Duration.ofHours(2); // to a phone that was off

    private final ServerSettingRepository settings;
    private final PushDeviceRepository devices;
    private final List<String> services;
    private final String contact;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private volatile KeyPair keys;

    public PushSender(ServerSettingRepository settings, PushDeviceRepository devices,
                      @Value("${push.services}") List<String> services, @Value("${app.url}") String contact) {
        this.settings = settings;
        this.devices = devices;
        this.services = services;
        this.contact = contact;
    }

    /** What browsers need to know to accept messages from this server and no other. */
    public String publicKey() {
        return WebPush.encode(WebPush.publicBytes((ECPublicKey) keys().getPublic()));
    }

    /** Browsers choose the address messages go to, so only the services known to be theirs are accepted. */
    public boolean isKnownService(String endpoint) {
        try {
            URI address = URI.create(endpoint);
            return address.getHost() != null && services.stream().anyMatch(service -> isAt(address, service));
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    /** Always over HTTPS, except for a service listed with http:// in front, which the tests use for their own. */
    private static boolean isAt(URI address, String service) {
        URI known = URI.create(service.contains("://") ? service : "https://" + service);
        String host = address.getHost();
        return known.getScheme().equals(address.getScheme()) && (host.equals(known.getHost()) || host.endsWith("." + known.getHost()));
    }

    /** Can this server lock a message with these? */
    public boolean areUsableKeys(String p256dh, String auth) {
        try {
            byte[] secret = WebPush.decode(auth);
            WebPush.lock(new byte[]{1}, WebPush.decode(p256dh), secret);
            return secret.length == 16;
        } catch (GeneralSecurityException | IllegalArgumentException | NullPointerException e) {
            return false;
        }
    }

    /**
     * Send one message to one device. A device that has stopped listening is forgotten.
     *
     * @param topic a newer message with the same topic takes the place of one that hasn't been shown yet
     */
    public void send(PushDevice device, String message, String topic) {
        try {
            URI endpoint = URI.create(device.getEndpoint());
            byte[] locked = WebPush.lock(message.getBytes(StandardCharsets.UTF_8), WebPush.decode(device.getP256dh()), WebPush.decode(device.getAuth()));
            HttpResponse<String> answer = http.send(HttpRequest.newBuilder(endpoint)
                    .timeout(Duration.ofSeconds(20))
                    .header("Authorization", WebPush.signature(endpoint, contact, keys(), Instant.now().plus(Duration.ofHours(12))))
                    .header("Content-Encoding", "aes128gcm")
                    .header("Content-Type", "application/octet-stream")
                    .header("TTL", String.valueOf(WORTH_SHOWING.toSeconds()))
                    .header("Urgency", "high") // otherwise a phone in a pocket shows it whenever it likes
                    .header("Topic", topic)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(locked))
                    .build(), HttpResponse.BodyHandlers.ofString());
            if (answer.statusCode() == 404 || answer.statusCode() == 410) {
                devices.deleteById(device.getId());
            } else if (answer.statusCode() >= 300) {
                log.warn("{} refused a notification with {}: {}", endpoint.getHost(), answer.statusCode(), answer.body());
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (IOException | GeneralSecurityException | RuntimeException e) {
            log.warn("A notification wasn't sent", e);
        }
    }

    /** Made once and kept in the database: with other keys, every device would have to be asked again. */
    private KeyPair keys() {
        if (keys == null) {
            synchronized (this) {
                if (keys == null) keys = savedKeys();
            }
        }
        return keys;
    }

    private KeyPair savedKeys() {
        String saved = settings.findById(KEYS).map(ServerSetting::getValue).orElseGet(() -> {
            KeyPair fresh = WebPush.newKeys();
            String text = WebPush.encode(WebPush.publicBytes((ECPublicKey) fresh.getPublic()))
                    + " " + WebPush.encode(WebPush.privateBytes((ECPrivateKey) fresh.getPrivate()));
            try {
                return settings.saveAndFlush(new ServerSetting(KEYS, text)).getValue();
            } catch (DataIntegrityViolationException anotherServerWasFirst) {
                return settings.findById(KEYS).orElseThrow().getValue();
            }
        });
        try {
            String[] parts = saved.split(" ");
            return WebPush.keysFrom(WebPush.decode(parts[0]), WebPush.decode(parts[1]));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("The saved notification keys can't be read", e);
        }
    }
}
