package com.habittracker.habit_tracker.util;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

import java.io.IOException;
import java.io.InputStream;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.function.Predicate;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** The cases live in streak-cases.json, which the frontend's tests read too. */
class StreakCalculatorTest {

    @TestFactory
    List<DynamicTest> sharedCases() throws IOException {
        List<DynamicTest> tests = new ArrayList<>();
        try (InputStream file = getClass().getResourceAsStream("/streak-cases.json")) {
            for (JsonNode example : new ObjectMapper().readTree(file)) {
                tests.add(DynamicTest.dynamicTest(example.get("name").asText(), () -> check(example)));
            }
        }
        return tests;
    }

    private static void check(JsonNode example) {
        LocalDate today = LocalDate.parse(example.get("today").asText());
        List<Integer> days = new ArrayList<>();
        example.get("schedule").forEach(day -> days.add(day.asInt()));
        Set<DayOfWeek> schedule = Schedule.parse(Schedule.format(days));
        List<LocalDate> kept = new ArrayList<>();
        example.get("kept").forEach(day -> kept.add(LocalDate.parse(day.asText())));

        Predicate<LocalDate> isDue = day -> Schedule.isDue(day, schedule) && !isPaused(day, example.path("pauses"));

        assertEquals(example.get("current").asInt(), StreakCalculator.current(kept, isDue, today), "current streak");
        assertEquals(example.get("best").asInt(), StreakCalculator.best(kept, isDue, today), "best streak");
    }

    private static boolean isPaused(LocalDate day, JsonNode pauses) {
        for (JsonNode pause : pauses) {
            boolean begun = !day.isBefore(LocalDate.parse(pause.get("from").asText()));
            boolean over = !pause.get("until").isNull() && day.isAfter(LocalDate.parse(pause.get("until").asText()));
            if (begun && !over) return true;
        }
        return false;
    }
}
