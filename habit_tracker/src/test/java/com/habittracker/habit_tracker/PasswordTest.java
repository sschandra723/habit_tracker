package com.habittracker.habit_tracker;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class PasswordTest extends ApiCalls {

    private static final BlockingQueue<JsonNode> MAIL = new LinkedBlockingQueue<>();

    /** Plays the script in the owner's Google account, which answers from a second address. */
    @DynamicPropertySource
    static void playTheMailScript(DynamicPropertyRegistry properties) throws IOException {
        HttpServer script = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        script.createContext("/exec", exchange -> {
            MAIL.add(new ObjectMapper().readTree(exchange.getRequestBody()));
            exchange.getResponseHeaders().add("Location", "/answer");
            exchange.sendResponseHeaders(302, -1);
        });
        script.createContext("/answer", exchange -> {
            exchange.sendResponseHeaders(200, 4);
            exchange.getResponseBody().write("sent".getBytes());
            exchange.close();
        });
        script.start();
        properties.add("mail.url", () -> "http://localhost:" + script.getAddress().getPort() + "/exec");
        properties.add("mail.key", () -> "a-key");
    }

    private int refresh(String refreshToken) throws Exception {
        return send(HttpMethod.POST, "/api/auth/refresh", null, "{\"refreshToken\":\"" + refreshToken + "\"}").status();
    }

    private Reply changePassword(Person who, String current, String next) throws Exception {
        return send(HttpMethod.POST, "/api/users/me/password", who.accessToken(), "{\"current\":\"%s\",\"password\":\"%s\"}".formatted(current, next));
    }

    private int ask(String email) throws Exception {
        return send(HttpMethod.POST, "/api/auth/forgot", null, "{\"email\":\"" + email + "\"}").status();
    }

    private Reply reset(String token, String password) throws Exception {
        return send(HttpMethod.POST, "/api/auth/reset", null, "{\"token\":\"%s\",\"password\":\"%s\"}".formatted(token, password));
    }

    @Test
    void changingItSignsOutEveryOtherDevice() throws Exception {
        Person asha = signUp("Asha");
        assertEquals("That isn't your current password.", changePassword(asha, "not-it-at-all", "another-password").message());
        assertEquals(400, changePassword(asha, PASSWORD, "short").status());
        assertEquals(200, refresh(asha.refreshToken()));

        Reply changed = changePassword(asha, PASSWORD, "another-password");
        assertEquals(200, changed.status());
        assertEquals(401, refresh(asha.refreshToken()), "the old session is over");
        assertEquals(200, refresh(changed.body().get("refreshToken").asText()), "this device stays signed in");
        assertEquals(401, logIn(asha.email(), PASSWORD).status());
        assertEquals(200, logIn(asha.email(), "another-password").status());
    }

    @Test
    void aForgottenPasswordIsReplacedThroughALinkThatWorksOnce() throws Exception {
        Person asha = signUp("Asha");
        assertTrue(send(HttpMethod.GET, "/api/auth/options", null, null).body().get("passwordReset").asBoolean());
        assertEquals(202, ask(asha.email().toUpperCase()));

        JsonNode mail = MAIL.poll(10, TimeUnit.SECONDS);
        assertNotNull(mail, "no email came");
        assertEquals("a-key", mail.get("key").asText());
        assertEquals(asha.email(), mail.get("to").asText());
        String text = mail.get("text").asText();
        assertTrue(text.startsWith("Hi Asha,"), text);
        String token = text.replaceAll("(?s).*http://localhost:3000/reset#(\\S+).*", "$1");
        assertTrue(mail.get("html").asText().contains("/reset#" + token));

        assertEquals(400, reset("made-up", "a-new-password").status());
        assertEquals(400, reset(token, "short").status());
        Reply done = reset(token, "a-new-password");
        assertEquals(200, done.status(), done.body().toString());
        assertEquals(200, send(HttpMethod.GET, "/api/users/me", done.body().get("accessToken").asText(), null).status());
        assertEquals(401, refresh(asha.refreshToken()));
        assertEquals(200, logIn(asha.email(), "a-new-password").status());
        assertEquals(400, reset(token, "yet-another-one").status(), "the link only works once");
    }

    @Test
    void askingNeverTellsWhetherThereIsAnAccountAndCannotFloodAnyone() throws Exception {
        assertEquals(202, ask("nobody@example.com"));
        assertNull(MAIL.poll(1, TimeUnit.SECONDS));

        Person ravi = signUp("Ravi");
        for (int i = 0; i < 3; i++) {
            assertEquals(202, ask(ravi.email()));
            assertNotNull(MAIL.poll(10, TimeUnit.SECONDS));
        }
        assertEquals(202, ask(ravi.email()));
        assertNull(MAIL.poll(1, TimeUnit.SECONDS), "a fourth within the hour isn't sent");
        assertFalse(send(HttpMethod.GET, "/api/users/me", ravi.accessToken(), null).body().has("tokensValidFrom"));
    }
}
