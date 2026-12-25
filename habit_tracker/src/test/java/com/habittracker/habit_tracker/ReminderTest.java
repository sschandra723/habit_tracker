package com.habittracker.habit_tracker;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.habittracker.habit_tracker.service.ReminderService;
import com.habittracker.habit_tracker.util.WebPush;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;

import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.Signature;
import java.security.interfaces.ECPublicKey;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.Map;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.LinkedBlockingQueue;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Plays the browser and its notification service, and reads what arrives the way a browser would. */
@SpringBootTest(properties = "own.url=http://localhost:9")
class ReminderTest extends ApiCalls {

    private static final ZoneId INDIA = ZoneId.of("Asia/Kolkata");
    private static final byte[] SECRET = "sixteen bytes ok".getBytes(StandardCharsets.US_ASCII);

    private record Received(String path, String authorization, byte[] body) {}

    private static final BlockingQueue<Received> RECEIVED = new LinkedBlockingQueue<>();
    private static final Map<String, Integer> ANSWERS = new ConcurrentHashMap<>();
    private static final HttpServer SERVICE = notificationService();

    private static HttpServer notificationService() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
            server.createContext("/", exchange -> {
                String path = exchange.getRequestURI().getPath();
                RECEIVED.add(new Received(path, exchange.getRequestHeaders().getFirst("Authorization"), exchange.getRequestBody().readAllBytes()));
                exchange.sendResponseHeaders(ANSWERS.getOrDefault(path, 201), -1);
                exchange.close();
            });
            server.start();
            return server;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @Autowired private ReminderService reminders;
    private final KeyPair browser = WebPush.newKeys();
    private final LocalDate today = LocalDate.now(INDIA);

    @BeforeEach
    void nothingReceivedYet() {
        RECEIVED.clear();
    }

    private Instant inIndia(String time) {
        return today.atTime(LocalTime.parse(time)).atZone(INDIA).toInstant();
    }

    private String address(String name) {
        return "http://localhost:" + SERVICE.getAddress().getPort() + "/" + name;
    }

    private Reply allow(Person who, String endpoint) throws Exception {
        return send(HttpMethod.POST, "/api/reminders/devices", who.accessToken(), "{\"endpoint\":\"%s\",\"p256dh\":\"%s\",\"auth\":\"%s\"}"
                .formatted(endpoint, WebPush.encode(WebPush.publicBytes((ECPublicKey) browser.getPublic())), WebPush.encode(SECRET)));
    }

    /** Sets a reminder and forgets that it may have passed already today, so the tests work at any hour. */
    private void remindAt(Person who, long habit, String time) throws Exception {
        assertEquals(204, send(HttpMethod.PUT, "/api/habits/" + habit + "/reminder", who.accessToken(), "{\"at\":\"%s\",\"zone\":\"Asia/Kolkata\"}".formatted(time)).status());
        jdbc.update("update habits set reminded_on = null where id = ?", habit);
    }

    @Autowired private org.springframework.jdbc.core.JdbcTemplate jdbc;

    private JsonNode read(Received received) throws Exception {
        ByteBuffer body = ByteBuffer.wrap(received.body());
        byte[] salt = new byte[16];
        body.get(salt);
        assertEquals(4096, body.getInt());
        byte[] serverKey = new byte[body.get()];
        body.get(serverKey);
        byte[] locked = new byte[body.remaining()];
        body.get(locked);

        KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(browser.getPrivate());
        agreement.doPhase(WebPush.keysFrom(serverKey, new byte[]{1}).getPublic(), true);
        byte[] browserKey = WebPush.publicBytes((ECPublicKey) browser.getPublic());
        byte[] input = hmac(hmac(SECRET, agreement.generateSecret()), "WebPush: info\0".getBytes(), browserKey, serverKey, new byte[]{1});
        byte[] base = hmac(salt, input);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(Arrays.copyOf(hmac(base, "Content-Encoding: aes128gcm\0\1".getBytes()), 16), "AES"),
                new GCMParameterSpec(128, Arrays.copyOf(hmac(base, "Content-Encoding: nonce\0\1".getBytes()), 12)));
        byte[] text = cipher.doFinal(locked);
        assertEquals(2, text[text.length - 1]);
        return new ObjectMapper().readTree(Arrays.copyOf(text, text.length - 1));
    }

    private static byte[] hmac(byte[] key, byte[]... data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(key, "HmacSHA256"));
        for (byte[] part : data) mac.update(part);
        return mac.doFinal();
    }

    @Test
    void aReminderArrivesOnceAtItsTimeAndOnlyTheBrowserCanReadIt() throws Exception {
        Person asha = signUp("Asha");
        long read = createHabit(asha, "{\"name\":\"Read \\\"20\\\" pages\"}");
        assertEquals(204, allow(asha, address("asha")).status());
        remindAt(asha, read, "20:30");
        assertEquals("20:30", habit(asha, read).get("remindAt").asText());
        assertEquals("Asia/Kolkata", habit(asha, read).get("remindZone").asText());

        reminders.sendDue(inIndia("20:29"));
        assertTrue(RECEIVED.isEmpty(), "too early");
        reminders.sendDue(inIndia("20:30"));
        reminders.sendDue(inIndia("20:31"));
        assertEquals(1, RECEIVED.size());

        Received received = RECEIVED.take();
        JsonNode message = read(received);
        assertEquals("Read \"20\" pages", message.get("title").asText());
        assertEquals("Today is still open.", message.get("body").asText());
        assertEquals("/habit/" + read, message.get("url").asText());
        assertEquals("Done", message.get("keepLabel").asText());

        // Signed with the key the app told the browser to expect
        String key = send(HttpMethod.GET, "/api/reminders/options", null, null).body().get("key").asText();
        assertTrue(received.authorization().endsWith(", k=" + key));
        String[] token = received.authorization().replaceAll("vapid t=([^,]+),.*", "$1").split("\\.");
        Signature signature = Signature.getInstance("SHA256withECDSAinP1363Format");
        signature.initVerify(WebPush.keysFrom(WebPush.decode(key), new byte[]{1}).getPublic());
        signature.update((token[0] + "." + token[1]).getBytes());
        assertTrue(signature.verify(WebPush.decode(token[2])));
        JsonNode claims = new ObjectMapper().readTree(WebPush.decode(token[1]));
        assertEquals("http://localhost:" + SERVICE.getAddress().getPort(), claims.get("aud").asText());

        // And its button keeps the day, for that habit and nothing else
        String keepToken = message.get("keepToken").asText();
        assertEquals("Kept. Another star is lit.", send(HttpMethod.POST, "/api/reminders/keep", null, "{\"token\":\"" + keepToken + "\"}").message());
        assertEquals("[\"" + today + "\"]", habit(asha, read).get("completedDates").toString());
        assertEquals(401, send(HttpMethod.GET, "/api/habits", keepToken, null).status());
        assertEquals(401, send(HttpMethod.POST, "/api/reminders/keep", null, "{\"token\":\"" + asha.accessToken() + "\"}").status());
    }

    @Test
    void nobodyIsRemindedOfWhatIsDoneRestingOrLongPast() throws Exception {
        Person asha = signUp("Asha");
        allow(asha, address("asha2"));
        long kept = createHabit(asha, "{\"name\":\"Kept\"}");
        long resting = createHabit(asha, "{\"name\":\"Resting\"}");
        long offDay = createHabit(asha, "{\"name\":\"Off\",\"schedule\":[%d]}".formatted(today.plusDays(1).getDayOfWeek().getValue()));
        long missed = createHabit(asha, "{\"name\":\"Missed\"}");
        for (long habit : new long[]{kept, resting, offDay}) remindAt(asha, habit, "12:00");
        remindAt(asha, missed, "09:00");
        send(HttpMethod.PUT, "/api/logs/" + kept + "/days/" + today, asha.accessToken(), null);
        send(HttpMethod.POST, "/api/habits/pause", asha.accessToken(), "{\"habits\":[%d],\"from\":\"%s\"}".formatted(resting, today));
        reminders.sendDue(inIndia("12:01"));
        assertTrue(RECEIVED.isEmpty());

        send(HttpMethod.DELETE, "/api/habits/" + missed + "/reminder", asha.accessToken(), null);
        assertTrue(habit(asha, missed).get("remindAt").isNull());
    }

    @Test
    void aReminderForACountedHabitSaysHowFarItIsAndAddsToIt() throws Exception {
        Person asha = signUp("Asha");
        allow(asha, address("asha3"));
        long water = createHabit(asha, "{\"name\":\"Water\",\"target\":8,\"unit\":\"glasses\"}");
        send(HttpMethod.PUT, "/api/logs/" + water + "/days/" + today + "?amount=6", asha.accessToken(), null);
        remindAt(asha, water, "18:00");
        reminders.sendDue(inIndia("18:00"));

        JsonNode message = read(RECEIVED.take());
        assertEquals("6 of 8 glasses so far today.", message.get("body").asText());
        assertEquals("Add 1", message.get("keepLabel").asText());
        String press = "{\"token\":\"" + message.get("keepToken").asText() + "\"}";
        assertEquals("7 of 8 glasses today.", send(HttpMethod.POST, "/api/reminders/keep", null, press).message());
        assertEquals("8 of 8 glasses. Another star is lit.", send(HttpMethod.POST, "/api/reminders/keep", null, press).message());
    }

    @Test
    void devicesComeAndGo() throws Exception {
        Person asha = signUp("Asha");
        Person ravi = signUp("Ravi");
        String shared = address("shared");
        String test = "{\"endpoint\":\"" + shared + "\"}";
        assertEquals(400, allow(asha, "https://example.com/steal").status(), "only the services browsers really use");
        assertEquals(400, allow(asha, "https://localhost.example.com/x").status());
        allow(asha, shared);
        assertEquals(204, send(HttpMethod.POST, "/api/reminders/test", asha.accessToken(), test).status());
        assertEquals("Reminders are on", read(RECEIVED.take()).get("title").asText());

        allow(ravi, shared); // the same browser, now used by someone else
        assertEquals(404, send(HttpMethod.POST, "/api/reminders/test", asha.accessToken(), test).status());
        ANSWERS.put("/shared", 410); // the browser took its permission back
        assertEquals(204, send(HttpMethod.POST, "/api/reminders/test", ravi.accessToken(), test).status());
        assertEquals(404, send(HttpMethod.POST, "/api/reminders/test", ravi.accessToken(), test).status());

        allow(ravi, address("ravi"));
        send(HttpMethod.POST, "/api/reminders/devices/forget", ravi.accessToken(), "{\"endpoint\":\"" + address("ravi") + "\"}");
        assertEquals(404, send(HttpMethod.POST, "/api/reminders/test", ravi.accessToken(), "{\"endpoint\":\"" + address("ravi") + "\"}").status());
        assertFalse(send(HttpMethod.GET, "/api/reminders/options", null, null).body().get("onTime").asBoolean(), "this database can't wake anything");
    }
}
