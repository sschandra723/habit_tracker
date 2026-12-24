package com.habittracker.habit_tracker;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import java.time.LocalDate;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

/** Drives the whole API the way a browser would, against an in-memory database. */
@SpringBootTest
@AutoConfigureMockMvc
class ApiTest {

    private static final String PASSWORD = "a-good-password";
    private static final AtomicInteger PEOPLE = new AtomicInteger();

    @Autowired private MockMvc mvc;
    private final ObjectMapper json = new ObjectMapper();

    private record Person(String email, String accessToken, String refreshToken) {}

    private record Reply(int status, JsonNode body) {
        String message() { return body.path("message").asText(); }
    }

    private Reply send(HttpMethod method, String path, String token, String body) throws Exception {
        MockHttpServletRequestBuilder request = MockMvcRequestBuilders.request(method, path);
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(body);
        MockHttpServletResponse response = mvc.perform(request).andReturn().getResponse();
        String text = response.getContentAsString();
        return new Reply(response.getStatus(), json.readTree(text.isEmpty() ? "{}" : text));
    }

    private Person signUp(String name) throws Exception {
        String email = name.toLowerCase() + PEOPLE.incrementAndGet() + "@example.com";
        Reply reply = send(HttpMethod.POST, "/api/auth/signup", null,
                """
                {"name":"%s","email":"%s","password":"%s"}""".formatted(name, email, PASSWORD));
        assertEquals(201, reply.status(), reply.body().toString());
        return new Person(email, reply.body().get("accessToken").asText(), reply.body().get("refreshToken").asText());
    }

    private Reply logIn(String email, String password) throws Exception {
        return send(HttpMethod.POST, "/api/auth/login", null,
                """
                {"email":"%s","password":"%s"}""".formatted(email, password));
    }

    private long createHabit(Person owner, String body) throws Exception {
        Reply reply = send(HttpMethod.POST, "/api/habits", owner.accessToken(), body);
        assertEquals(200, reply.status(), reply.body().toString());
        return reply.body().get("id").asLong();
    }

    private JsonNode onlyHabit(Person owner) throws Exception {
        JsonNode habits = send(HttpMethod.GET, "/api/habits", owner.accessToken(), null).body();
        assertEquals(1, habits.size());
        return habits.get(0);
    }

    // ── Accounts ─────────────────────────────────────────────────────────────

    @Test
    void signingUpWithSomeoneElsesIdDoesNotTakeOverTheirAccount() throws Exception {
        Person asha = signUp("Asha");
        long ashaId = send(HttpMethod.GET, "/api/users/me", asha.accessToken(), null).body().get("id").asLong();

        Reply attack = send(HttpMethod.POST, "/api/auth/signup", null,
                """
                {"id":%d,"name":"Mallory","email":"mallory@example.com","password":"%s"}""".formatted(ashaId, PASSWORD));
        assertEquals(201, attack.status());

        long malloryId = send(HttpMethod.GET, "/api/users/me", attack.body().get("accessToken").asText(), null)
                .body().get("id").asLong();
        assertNotEquals(ashaId, malloryId);
        assertEquals(200, logIn(asha.email(), PASSWORD).status());
        assertEquals("Asha", send(HttpMethod.GET, "/api/users/me", asha.accessToken(), null).body().get("name").asText());
    }

    @Test
    void anEmailCanOnlySignUpOnceWhateverItsCapitals() throws Exception {
        Person asha = signUp("Asha");
        Reply again = send(HttpMethod.POST, "/api/auth/signup", null,
                """
                {"name":"Asha","email":"%s","password":"%s"}""".formatted(asha.email().toUpperCase(), PASSWORD));
        assertEquals(409, again.status());
        assertEquals(200, logIn(asha.email().toUpperCase(), PASSWORD).status());
    }

    @Test
    void aWrongPasswordAndAnUnknownEmailLookTheSame() throws Exception {
        Person asha = signUp("Asha");
        Reply wrongPassword = logIn(asha.email(), "not-the-password");
        Reply unknownEmail = logIn("nobody@example.com", PASSWORD);
        assertEquals(401, wrongPassword.status());
        assertEquals(401, unknownEmail.status());
        assertEquals(wrongPassword.message(), unknownEmail.message());
    }

    @Test
    void eachTokenOnlyWorksWhereItBelongs() throws Exception {
        Person asha = signUp("Asha");
        assertEquals(401, send(HttpMethod.GET, "/api/habits", asha.refreshToken(), null).status());
        assertEquals(401, refresh(asha.accessToken()).status());

        Reply renewed = refresh(asha.refreshToken());
        assertEquals(200, renewed.status());
        assertEquals(200, send(HttpMethod.GET, "/api/habits", renewed.body().get("accessToken").asText(), null).status());
        assertEquals(200, refresh(renewed.body().get("refreshToken").asText()).status());
    }

    private Reply refresh(String token) throws Exception {
        return send(HttpMethod.POST, "/api/auth/refresh", null, "{\"refreshToken\":\"" + token + "\"}");
    }

    @Test
    void aBadFieldIsNamedInTheReply() throws Exception {
        Reply reply = send(HttpMethod.POST, "/api/auth/signup", null,
                """
                {"name":"Asha","email":"asha-short@example.com","password":"short"}""");
        assertEquals(400, reply.status());
        assertEquals(reply.message(), reply.body().get("fields").get("password").asText());
    }

    // ── Whose habit is it ────────────────────────────────────────────────────

    @Test
    void nobodyCanSeeOrChangeSomeoneElsesHabit() throws Exception {
        Person asha = signUp("Asha");
        Person ben = signUp("Ben");
        long habit = createHabit(asha, "{\"name\":\"Asha's habit\"}");
        String day = LocalDate.now().toString();

        for (String view : new String[]{"streak", "longest-streak", "calendar", "weekly", "analytics"}) {
            assertEquals(404, send(HttpMethod.GET, "/api/logs/" + habit + "/" + view, ben.accessToken(), null).status(), view);
            assertEquals(200, send(HttpMethod.GET, "/api/logs/" + habit + "/" + view, asha.accessToken(), null).status(), view);
        }
        assertEquals(404, send(HttpMethod.POST, "/api/logs/" + habit + "/mark", ben.accessToken(), null).status());
        assertEquals(404, send(HttpMethod.PUT, "/api/logs/" + habit + "/days/" + day, ben.accessToken(), null).status());
        assertEquals(404, send(HttpMethod.DELETE, "/api/logs/" + habit + "/days/" + day, ben.accessToken(), null).status());
        assertEquals(404, send(HttpMethod.PUT, "/api/habits/" + habit, ben.accessToken(), "{\"name\":\"Mine now\"}").status());
        assertEquals(404, send(HttpMethod.PATCH, "/api/habits/" + habit + "/constellation", ben.accessToken(), "{\"constellation\":\"Orion\"}").status());
        assertEquals(404, send(HttpMethod.DELETE, "/api/habits/" + habit, ben.accessToken(), null).status());

        assertEquals("Asha's habit", onlyHabit(asha).get("name").asText());
        assertEquals(0, send(HttpMethod.GET, "/api/habits", ben.accessToken(), null).body().size());
    }

    @Test
    void signingInIsRequiredButAnUnknownAddressIsNotMistakenForThat() throws Exception {
        Person asha = signUp("Asha");
        assertEquals(401, send(HttpMethod.GET, "/api/habits", null, null).status());
        assertEquals(401, send(HttpMethod.GET, "/api/habits", "not.a.token", null).status());
        assertEquals(404, send(HttpMethod.GET, "/api/nothing-here", asha.accessToken(), null).status());
        assertEquals(200, send(HttpMethod.GET, "/api/health", null, null).status());
        assertEquals(200, send(HttpMethod.GET, "/health", null, null).status());
    }

    // ── Keeping days ─────────────────────────────────────────────────────────

    @Test
    void aDayCanBeKeptTwiceAndTakenBackTwice() throws Exception {
        Person asha = signUp("Asha");
        long habit = createHabit(asha, "{\"name\":\"Read\"}");
        String path = "/api/logs/" + habit + "/days/2026-12-24";

        assertEquals(204, send(HttpMethod.PUT, path, asha.accessToken(), null).status());
        assertEquals(204, send(HttpMethod.PUT, path, asha.accessToken(), null).status());
        assertEquals("[\"2026-12-24\"]", onlyHabit(asha).get("completedDates").toString());

        assertEquals(204, send(HttpMethod.DELETE, path, asha.accessToken(), null).status());
        assertEquals(204, send(HttpMethod.DELETE, path, asha.accessToken(), null).status());
        assertEquals("[]", onlyHabit(asha).get("completedDates").toString());
    }

    @Test
    void daysThatHaveNotHappenedOrDoNotExistAreRefused() throws Exception {
        Person asha = signUp("Asha");
        String days = "/api/logs/" + createHabit(asha, "{\"name\":\"Read\"}") + "/days/";
        assertEquals(400, send(HttpMethod.PUT, days + LocalDate.now().plusDays(3), asha.accessToken(), null).status());
        assertEquals(400, send(HttpMethod.PUT, days + "2026-02-30", asha.accessToken(), null).status());
        assertEquals(400, send(HttpMethod.PUT, days + "yesterday", asha.accessToken(), null).status());
    }

    @Test
    void aStreakIsStillThereInTheMorning() throws Exception {
        Person asha = signUp("Asha");
        long habit = createHabit(asha, "{\"name\":\"Read\"}");
        for (String day : new String[]{"2026-12-22", "2026-12-23", "2026-12-24"}) {
            send(HttpMethod.PUT, "/api/logs/" + habit + "/days/" + day, asha.accessToken(), null);
        }
        String streak = "/api/logs/" + habit + "/streak?today=";
        assertEquals(3, send(HttpMethod.GET, streak + "2026-12-25", asha.accessToken(), null).body().get("streak").asInt());
        assertEquals(0, send(HttpMethod.GET, streak + "2026-12-26", asha.accessToken(), null).body().get("streak").asInt());
    }

    // ── Schedules and constellations ─────────────────────────────────────────

    @Test
    void aScheduleIsKeptUnlessItIsChanged() throws Exception {
        Person asha = signUp("Asha");
        long habit = createHabit(asha, "{\"name\":\"Gym\",\"schedule\":[5,1,3]}");
        assertEquals("[1,3,5]", onlyHabit(asha).get("schedule").toString());

        send(HttpMethod.PUT, "/api/habits/" + habit, asha.accessToken(), "{\"name\":\"Gym session\"}");
        assertEquals("[1,3,5]", onlyHabit(asha).get("schedule").toString());

        send(HttpMethod.PUT, "/api/habits/" + habit, asha.accessToken(), "{\"name\":\"Gym\",\"schedule\":[]}");
        assertEquals("[1,2,3,4,5,6,7]", onlyHabit(asha).get("schedule").toString());

        assertEquals(400, send(HttpMethod.POST, "/api/habits", asha.accessToken(), "{\"name\":\"Gym\",\"schedule\":[8]}").status());
    }

    @Test
    void choosingANewConstellationKeepsTheOldOne() throws Exception {
        Person asha = signUp("Asha");
        long habit = createHabit(asha,
                "{\"name\":\"Read\",\"targetConstellation\":\"Crux\",\"constellationStartDate\":\"2026-12-01\"}");
        String path = "/api/habits/" + habit + "/constellation";

        send(HttpMethod.PATCH, path, asha.accessToken(), "{\"constellation\":\"Orion\",\"startedOn\":\"2026-12-06\"}");
        assertEquals("[{\"constellation\":\"Crux\",\"startedOn\":\"2026-12-01\"},{\"constellation\":\"Orion\",\"startedOn\":\"2026-12-06\"}]",
                onlyHabit(asha).get("goals").toString());

        // Changing your mind on the same day replaces the choice instead of adding another
        send(HttpMethod.PATCH, path, asha.accessToken(), "{\"constellation\":\"Lyra\",\"startedOn\":\"2026-12-06\"}");
        assertEquals("[{\"constellation\":\"Crux\",\"startedOn\":\"2026-12-01\"},{\"constellation\":\"Lyra\",\"startedOn\":\"2026-12-06\"}]",
                onlyHabit(asha).get("goals").toString());
        assertEquals("Lyra", onlyHabit(asha).get("targetConstellation").asText());

        assertEquals(400, send(HttpMethod.PATCH, path, asha.accessToken(), "{\"constellation\":\"Nowhere\"}").status());
    }

    @Test
    void deletingAHabitDeletesEverythingAboutIt() throws Exception {
        Person asha = signUp("Asha");
        long habit = createHabit(asha,
                "{\"name\":\"Read\",\"targetConstellation\":\"Crux\",\"constellationStartDate\":\"2026-12-01\"}");
        send(HttpMethod.PUT, "/api/logs/" + habit + "/days/2026-12-01", asha.accessToken(), null);
        send(HttpMethod.PUT, "/api/logs/" + habit + "/days/2026-12-02", asha.accessToken(), null);

        assertEquals(204, send(HttpMethod.DELETE, "/api/habits/" + habit, asha.accessToken(), null).status());
        assertEquals(0, send(HttpMethod.GET, "/api/habits", asha.accessToken(), null).body().size());
        assertEquals(404, send(HttpMethod.GET, "/api/logs/" + habit + "/calendar", asha.accessToken(), null).status());
    }
}
