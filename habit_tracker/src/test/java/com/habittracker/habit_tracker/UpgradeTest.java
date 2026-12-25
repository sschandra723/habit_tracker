package com.habittracker.habit_tracker;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * Starts the app on a Postgres database made and filled by its first version, which is what
 * happens when a new version goes live. Skipped unless TEST_POSTGRES_URL points at a Postgres
 * that may be wiped; the checks on GitHub provide one.
 */
@SpringBootTest(properties = {
        "spring.jpa.hibernate.ddl-auto=update",
        "spring.sql.init.mode=always",
        "spring.sql.init.schema-locations=classpath:first-version.sql"})
@EnabledIfEnvironmentVariable(named = "TEST_POSTGRES_URL", matches = "jdbc:postgresql:.+")
class UpgradeTest extends ApiCalls {

    @DynamicPropertySource
    static void usePostgres(DynamicPropertyRegistry properties) {
        properties.add("spring.datasource.url", () -> System.getenv("TEST_POSTGRES_URL"));
        properties.add("spring.datasource.username", () -> System.getenv("TEST_POSTGRES_USER"));
        properties.add("spring.datasource.password", () -> System.getenv("TEST_POSTGRES_PASSWORD"));
    }

    @Autowired private JdbcTemplate database;

    /** Supabase shows every table to the web unless this is on. A new table has to be added to TableGuard. */
    @Test
    void everyTableIsShutToEveryoneButThisServer() {
        assertEquals(List.of(), database.queryForList("select tablename from pg_tables where schemaname = 'public' and not rowsecurity", String.class));
        assertEquals(1, database.queryForObject("select count(*) from users", Integer.class), "this server still gets in");
    }

    @Test
    void oldAccountsAndDaysAreStillThereAndEverythingNewWorksOnThem() throws Exception {
        Reply signedIn = logIn("asha@example.com", PASSWORD);
        assertEquals(200, signedIn.status(), signedIn.body().toString());
        String token = signedIn.body().get("accessToken").asText();

        JsonNode read = habit(token, "Read");
        assertEquals("[\"2026-04-01\",\"2026-04-02\",\"2026-04-03\"]", read.get("completedDates").toString());
        assertEquals("[{\"constellation\":\"Crux\",\"startedOn\":\"2026-04-01\"}]", read.get("goals").toString());
        assertEquals("[1,2,3,4,5,6,7]", read.get("schedule").toString());
        assertEquals("[]", habit(token, "Walk").get("goals").toString());

        // Days, including the one that was saved twice
        String days = "/api/logs/" + read.get("id") + "/days/";
        assertEquals(204, send(HttpMethod.PUT, days + "2026-04-04", token, null).status());
        assertEquals(204, send(HttpMethod.PUT, days + "2026-04-04", token, null).status());
        assertEquals(204, send(HttpMethod.DELETE, days + "2026-04-01", token, null).status());
        assertEquals("[\"2026-04-02\",\"2026-04-03\",\"2026-04-04\"]", habit(token, "Read").get("completedDates").toString());

        // Weekdays, and the next constellation
        assertEquals(200, send(HttpMethod.PUT, "/api/habits/" + read.get("id"), token, "{\"name\":\"Read\",\"schedule\":[1,3,5]}").status());
        assertEquals(200, send(HttpMethod.PATCH, "/api/habits/" + read.get("id") + "/constellation", token,
                "{\"constellation\":\"Orion\",\"startedOn\":\"2026-04-06\"}").status());
        read = habit(token, "Read");
        assertEquals("Before bed", read.get("description").asText());
        assertEquals("[1,3,5]", read.get("schedule").toString());
        assertEquals(2, read.get("goals").size());

        // Pausing, counting and reminders, on a habit from back then
        String id = read.get("id").asText();
        assertEquals(200, send(HttpMethod.POST, "/api/habits/pause", token, "{\"habits\":[],\"from\":\"2026-04-06\",\"until\":null}").status());
        assertEquals("[{\"from\":\"2026-04-06\",\"until\":null}]", habit(token, "Read").get("pauses").toString());
        assertEquals(200, send(HttpMethod.POST, "/api/habits/start-again", token, "{\"habits\":[" + id + "],\"today\":\"2026-04-10\"}").status());
        assertEquals("[{\"from\":\"2026-04-06\",\"until\":\"2026-04-09\"}]", habit(token, "Read").get("pauses").toString());
        assertEquals(200, send(HttpMethod.PUT, "/api/habits/" + id, token, "{\"name\":\"Read\",\"target\":20,\"unit\":\"pages\"}").status());
        assertEquals(204, send(HttpMethod.PUT, days + "2026-04-10?amount=5", token, null).status());
        assertEquals("{\"2026-04-10\":5}", habit(token, "Read").get("amounts").toString());
        assertEquals("[\"2026-04-02\",\"2026-04-03\",\"2026-04-04\"]", habit(token, "Read").get("completedDates").toString());
        assertEquals(204, send(HttpMethod.PUT, "/api/habits/" + id + "/reminder", token, "{\"at\":\"20:30\",\"zone\":\"Asia/Kolkata\"}").status());
        assertEquals("20:30", habit(token, "Read").get("remindAt").asText());
        assertEquals(200, send(HttpMethod.GET, "/api/reminders/options", null, null).status());

        // A new password
        String changed = "a-better-password";
        assertEquals(200, send(HttpMethod.POST, "/api/users/me/password", token,
                "{\"current\":\"" + PASSWORD + "\",\"password\":\"" + changed + "\"}").status());
        assertEquals(401, logIn("asha@example.com", PASSWORD).status());
        assertEquals(200, logIn("asha@example.com", changed).status());

        // Deleting, with the days, constellations and pauses that hang off it
        assertEquals(204, send(HttpMethod.DELETE, "/api/habits/" + read.get("id"), token, null).status());
        assertEquals(1, send(HttpMethod.GET, "/api/habits", token, null).body().size());
    }

    private JsonNode habit(String token, String name) throws Exception {
        for (JsonNode habit : send(HttpMethod.GET, "/api/habits", token, null).body()) {
            if (habit.get("name").asText().equals(name)) return habit;
        }
        throw new AssertionError(name + " is missing");
    }
}
