package com.habittracker.habit_tracker;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
class PausingAndCountingTest extends ApiCalls {

    private Reply pause(Person who, String habits, String from, String until) throws Exception {
        return send(HttpMethod.POST, "/api/habits/pause", who.accessToken(),
                "{\"habits\":%s,\"from\":\"%s\",\"until\":%s}".formatted(habits, from, until == null ? "null" : "\"" + until + "\""));
    }

    private int streak(Person who, long habit, String today) throws Exception {
        return send(HttpMethod.GET, "/api/logs/" + habit + "/streak?today=" + today, who.accessToken(), null).body().get("streak").asInt();
    }

    private String pauses(Person who, long habit) throws Exception {
        return habit(who, habit).get("pauses").toString();
    }

    // ── Pausing ──────────────────────────────────────────────────────────────

    @Test
    void aPauseKeepsTheStreakAlive() throws Exception {
        Person asha = signUp("Asha");
        long read = createHabit(asha, "{\"name\":\"Read\"}");
        for (String day : new String[]{"2026-12-18", "2026-12-19", "2026-12-20"}) {
            send(HttpMethod.PUT, "/api/logs/" + read + "/days/" + day, asha.accessToken(), null);
        }
        assertEquals(0, streak(asha, read, "2026-12-24"));

        Reply paused = pause(asha, "[" + read + "]", "2026-12-21", "2026-12-23");
        assertEquals(200, paused.status());
        assertEquals("[{\"from\":\"2026-12-21\",\"until\":\"2026-12-23\"}]", paused.body().get(0).get("pauses").toString());
        assertEquals(3, streak(asha, read, "2026-12-24"));
        assertEquals(0, streak(asha, read, "2026-12-25"), "the 24th was a normal day, and missed");
    }

    @Test
    void theLatestChoiceWinsWhereverPausesOverlap() throws Exception {
        Person asha = signUp("Asha");
        long read = createHabit(asha, "{\"name\":\"Read\"}");
        String only = "[" + read + "]";

        pause(asha, only, "2026-12-10", null);
        assertEquals("[{\"from\":\"2026-12-10\",\"until\":null}]", pauses(asha, read));
        pause(asha, only, "2026-12-15", "2026-12-20"); // now it's known when it ends
        assertEquals("[{\"from\":\"2026-12-10\",\"until\":\"2026-12-20\"}]", pauses(asha, read));
        pause(asha, only, "2027-01-05", "2027-01-08"); // another one, later
        pause(asha, only, "2026-12-01", "2026-12-02"); // and one forgotten earlier
        assertEquals("[{\"from\":\"2026-12-01\",\"until\":\"2026-12-02\"},{\"from\":\"2026-12-10\",\"until\":\"2026-12-20\"},{\"from\":\"2027-01-05\",\"until\":\"2027-01-08\"}]", pauses(asha, read));
    }

    @Test
    void startingAgainMakesTodayANormalDay() throws Exception {
        Person asha = signUp("Asha");
        long read = createHabit(asha, "{\"name\":\"Read\"}");
        long walk = createHabit(asha, "{\"name\":\"Walk\"}");

        assertEquals(2, pause(asha, "[]", "2026-12-20", null).body().size(), "no habits named means all of them");
        Reply again = send(HttpMethod.POST, "/api/habits/start-again", asha.accessToken(), "{\"habits\":[%d],\"today\":\"2026-12-25\"}".formatted(read));
        assertEquals("[{\"from\":\"2026-12-20\",\"until\":\"2026-12-24\"}]", again.body().get(0).get("pauses").toString());
        assertEquals("[{\"from\":\"2026-12-20\",\"until\":null}]", pauses(asha, walk));

        // On the day it began there's nothing left of it, and a pause that hasn't begun is called off
        send(HttpMethod.POST, "/api/habits/start-again", asha.accessToken(), "{\"today\":\"2026-12-20\"}");
        assertEquals("[]", pauses(asha, walk));
        pause(asha, "[" + walk + "]", "2027-02-01", "2027-02-05");
        send(HttpMethod.POST, "/api/habits/start-again", asha.accessToken(), "{\"habits\":[%d],\"today\":\"2026-12-25\"}".formatted(walk));
        assertEquals("[]", pauses(asha, walk));
    }

    @Test
    void nobodyCanPauseSomeoneElsesHabit() throws Exception {
        Person asha = signUp("Asha");
        Person ravi = signUp("Ravi");
        long read = createHabit(asha, "{\"name\":\"Read\"}");
        assertEquals(404, pause(ravi, "[" + read + "]", "2026-12-20", null).status());
        assertEquals(404, send(HttpMethod.POST, "/api/habits/start-again", ravi.accessToken(), "{\"habits\":[%d]}".formatted(read)).status());
        pause(ravi, "[]", "2026-12-20", null);
        assertEquals("[]", pauses(asha, read));
        assertEquals(400, pause(asha, "[" + read + "]", "2026-12-20", "2026-12-19").status());
    }

    // ── Counting ─────────────────────────────────────────────────────────────

    @Test
    void aCountedDayIsKeptOnceItsFull() throws Exception {
        Person asha = signUp("Asha");
        long water = createHabit(asha, "{\"name\":\"Drink water\",\"target\":8,\"unit\":\" glasses \"}");
        String day = "/api/logs/" + water + "/days/2026-12-24";

        assertEquals(204, send(HttpMethod.PUT, day + "?amount=3", asha.accessToken(), null).status());
        JsonNode habit = habit(asha, water);
        assertEquals("glasses", habit.get("unit").asText());
        assertEquals("{\"2026-12-24\":3}", habit.get("amounts").toString());
        assertEquals("[]", habit.get("completedDates").toString());
        assertEquals(0, streak(asha, water, "2026-12-24"));

        send(HttpMethod.PUT, day + "?amount=9", asha.accessToken(), null);
        assertEquals("[\"2026-12-24\"]", habit(asha, water).get("completedDates").toString());
        assertEquals(1, streak(asha, water, "2026-12-24"));

        send(HttpMethod.PUT, day + "?amount=7", asha.accessToken(), null);
        assertEquals("[]", habit(asha, water).get("completedDates").toString());
        send(HttpMethod.PUT, day, asha.accessToken(), null); // without a number: all of it
        assertEquals("{\"2026-12-24\":8}", habit(asha, water).get("amounts").toString());
        send(HttpMethod.PUT, day + "?amount=0", asha.accessToken(), null);
        assertEquals("{}", habit(asha, water).get("amounts").toString());
        assertEquals(400, send(HttpMethod.PUT, day + "?amount=-1", asha.accessToken(), null).status());
    }

    @Test
    void countingCanBeTurnedOnAndOffWithoutLosingDays() throws Exception {
        Person asha = signUp("Asha");
        long read = createHabit(asha, "{\"name\":\"Read\"}");
        String days = "/api/logs/" + read + "/days/";
        send(HttpMethod.PUT, days + "2026-12-20", asha.accessToken(), null);

        send(HttpMethod.PUT, "/api/habits/" + read, asha.accessToken(), "{\"name\":\"Read\",\"target\":20,\"unit\":\"pages\",\"step\":5}");
        send(HttpMethod.PUT, days + "2026-12-21?amount=5", asha.accessToken(), null);
        JsonNode habit = habit(asha, read);
        assertEquals(20, habit.get("target").asInt());
        assertEquals(5, habit.get("step").asInt());
        assertEquals("[\"2026-12-20\"]", habit.get("completedDates").toString());

        // A change that doesn't mention counting leaves it alone
        send(HttpMethod.PUT, "/api/habits/" + read, asha.accessToken(), "{\"name\":\"Read more\"}");
        assertEquals(20, habit(asha, read).get("target").asInt());

        send(HttpMethod.PUT, "/api/habits/" + read, asha.accessToken(), "{\"name\":\"Read\",\"target\":1}");
        habit = habit(asha, read);
        assertTrue(habit.get("target").isNull());
        assertEquals("[\"2026-12-20\"]", habit.get("completedDates").toString());
        send(HttpMethod.PUT, days + "2026-12-21", asha.accessToken(), null); // the day that was only started
        assertEquals("[\"2026-12-20\",\"2026-12-21\"]", habit(asha, read).get("completedDates").toString());
    }
}
