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

        assertEquals(example.get("current").asInt(), StreakCalculator.current(kept, day -> Schedule.isDue(day, schedule), today), "current streak");
        assertEquals(example.get("best").asInt(), StreakCalculator.best(kept, day -> Schedule.isDue(day, schedule), today), "best streak");
    }
}
