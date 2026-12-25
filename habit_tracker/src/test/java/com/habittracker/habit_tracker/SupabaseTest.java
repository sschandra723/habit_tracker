package com.habittracker.habit_tracker;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Starts the app on the database that Supabase really runs, and waits to be woken by it. Skipped
 * unless TEST_SUPABASE_URL points at one that may be changed; the checks on GitHub provide it.
 */
@SpringBootTest(properties = {
        "spring.jpa.hibernate.ddl-auto=update",
        "own.url=http://host.docker.internal:9200"}) // this computer, as the database in its container sees it
@EnabledIfEnvironmentVariable(named = "TEST_SUPABASE_URL", matches = "jdbc:postgresql:.+")
class SupabaseTest extends ApiCalls {

    private static final AtomicInteger VISITS = new AtomicInteger();

    @DynamicPropertySource
    static void useSupabase(DynamicPropertyRegistry properties) throws IOException {
        HttpServer door = HttpServer.create(new InetSocketAddress(9200), 0);
        door.createContext("/api/health", exchange -> {
            VISITS.incrementAndGet();
            exchange.sendResponseHeaders(200, -1);
            exchange.close();
        });
        door.start();
        properties.add("spring.datasource.url", () -> System.getenv("TEST_SUPABASE_URL"));
        properties.add("spring.datasource.username", () -> "postgres");
        properties.add("spring.datasource.password", () -> System.getenv("TEST_SUPABASE_PASSWORD"));
    }

    @Autowired private JdbcTemplate database;

    private static boolean within(int seconds, BooleanSupplier happened) throws InterruptedException {
        for (int i = 0; i < seconds * 5 && !happened.getAsBoolean(); i++) Thread.sleep(200);
        return happened.getAsBoolean();
    }

    private boolean keepsTime() {
        try {
            return send(HttpMethod.GET, "/api/reminders/options", null, null).body().get("onTime").asBoolean();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @Test
    void theDatabaseWakesTheServerShortlyBeforeAReminder() throws Exception {
        assertTrue(within(15, this::keepsTime), "the alarm couldn't be set");
        assertEquals(List.of("habittracker-tidy", "habittracker-wake"), database.queryForList("select jobname from cron.job order by jobname", String.class));

        // Look every two seconds instead of every five minutes
        String wake = database.queryForObject("select command from cron.job where jobname = 'habittracker-wake'", String.class);
        database.queryForObject("select cron.schedule('habittracker-wake', '2 seconds', ?)", Long.class, wake);
        Person asha = signUp("Asha");
        ZoneId india = ZoneId.of("Asia/Kolkata");
        remind(asha, LocalTime.now(india).plusMinutes(30));
        Thread.sleep(7_000);
        assertEquals(0, VISITS.get(), "half an hour before a reminder the server may sleep on");

        remind(asha, LocalTime.now(india).plusMinutes(5));
        assertTrue(within(20, () -> VISITS.get() > 0), "five minutes before, it should be woken");

        // And the scheduler's diary, which it never clears itself
        database.update(database.queryForObject("select command from cron.job where jobname = 'habittracker-tidy'", String.class));
    }

    private void remind(Person who, LocalTime at) throws Exception {
        long habit = createHabit(who, "{\"name\":\"Read\"}");
        assertEquals(204, send(HttpMethod.PUT, "/api/habits/" + habit + "/reminder", who.accessToken(),
                "{\"at\":\"%s\",\"zone\":\"Asia/Kolkata\"}".formatted(at.toString().substring(0, 5))).status());
    }

    @Test
    void everyTableIsShutToItsWebApi() throws Exception {
        signUp("Asha");
        assertEquals(List.of(), database.queryForList("select tablename from pg_tables where schemaname = 'public' and not rowsecurity", String.class));
    }
}
