package com.habittracker.habit_tracker.controller;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Open to everyone. */
@RestController
public class HealthController {

    private final JdbcTemplate database;

    public HealthController(JdbcTemplate database) {
        this.database = database;
    }

    @GetMapping({"/", "/api", "/api/"})
    public Map<String, String> root() {
        return Map.of(
                "status", "ok",
                "service", "HabitTracker API",
                "message", "Backend is running. Use /api/* endpoints.");
    }

    /** Whether the server is running. For Render, which would restart it if this said no. */
    @GetMapping("/health")
    public Map<String, String> running() {
        return Map.of("status", "healthy");
    }

    /**
     * Whether it can do its job, which takes the database too. The app waits for this before it sends
     * anything, and a daily call keeps the free database from being paused for lack of use.
     */
    @GetMapping("/api/health")
    public Map<String, String> ready() {
        database.queryForObject("select 1", Integer.class);
        return Map.of("status", "healthy");
    }
}
