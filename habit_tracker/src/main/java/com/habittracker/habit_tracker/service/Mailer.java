package com.habittracker.habit_tracker.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

/**
 * Sends email through a small script in the owner's Google account (docs/mail-script.js).
 *
 * Free Render servers may not use the ports email normally goes through, and email services want a
 * domain of your own. The script is an ordinary web address, and what it sends comes from Gmail.
 * Without MAIL_URL and MAIL_KEY no email is sent, and the app doesn't offer what would need it.
 */
@Component
public class Mailer {

    private static final Logger log = LoggerFactory.getLogger(Mailer.class);

    public record Mail(String to, String subject, String text, String html) {}

    private final ObjectMapper json;
    private final String url;
    private final String key;
    private final HttpClient http = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .followRedirects(HttpClient.Redirect.NORMAL) // Google answers from another address
            .build();

    public Mailer(ObjectMapper json, @Value("${mail.url}") String url, @Value("${mail.key}") String key) {
        this.json = json;
        this.url = url.trim();
        this.key = key.trim();
    }

    public boolean isReady() {
        return !url.isEmpty() && !key.isEmpty();
    }

    /** Takes a few seconds. Problems are logged, never thrown, because nobody is waiting for the answer. */
    public void send(Mail mail) {
        try {
            String body = json.writeValueAsString(Map.of(
                    "key", key, "to", mail.to(), "subject", mail.subject(), "text", mail.text(), "html", mail.html()));
            HttpResponse<String> answer = http.send(HttpRequest.newBuilder(URI.create(url))
                    .timeout(Duration.ofSeconds(60))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build(), HttpResponse.BodyHandlers.ofString());
            // The script answers "sent". Google shows its own pages, also with status 200, when something is wrong.
            if (answer.statusCode() != 200 || !answer.body().trim().equals("sent")) {
                log.warn("An email wasn't sent. The mail script answered {}: {}", answer.statusCode(),
                        answer.body().substring(0, Math.min(200, answer.body().length())));
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (Exception e) {
            log.warn("An email wasn't sent", e);
        }
    }

    static Mail passwordReset(String to, String name, String link) {
        String hello = name == null || name.isBlank() ? "Hi," : "Hi " + name.trim() + ",";
        String why = "Someone, hopefully you, asked for a new password for HabitTracker.";
        String after = "The link works once, within the next hour. If this wasn't you, there's nothing you need to do: your password stays as it is.";
        return new Mail(to, "Choose a new password",
                hello + "\n\n" + why + " Choose one here:\n\n" + link + "\n\n" + after + "\n",
                """
                <div style="font: 16px/1.5 sans-serif; color: #1d2349; max-width: 32em">
                <p>%s</p>
                <p>%s</p>
                <p><a href="%s" style="display: inline-block; padding: 10px 22px; border-radius: 99px; background: #ffbf4d; color: #2b1a00; font-weight: bold; text-decoration: none">Choose a new password</a></p>
                <p>%s</p>
                </div>
                """.formatted(HtmlUtils.htmlEscape(hello), why, HtmlUtils.htmlEscape(link), after));
    }
}
