package com.habittracker.habit_tracker.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Open to everyone. The frontend calls /api/health as soon as it loads, to wake a sleeping server early. */
@RestController
public class HealthController {

    @GetMapping({"/", "/api", "/api/"})
    public Map<String, String> root() {
        return Map.of(
                "status", "ok",
                "service", "HabitTracker API",
                "message", "Backend is running. Use /api/* endpoints.");
    }

    @GetMapping({"/health", "/api/health"})
    public Map<String, String> health() {
        return Map.of("status", "healthy");
    }
}
