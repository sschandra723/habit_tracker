package com.habittracker.habit_tracker.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.ConnectionCallback;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Keeps the tables for this server alone.
 *
 * Supabase puts a web API of its own in front of the tables in a database. This app doesn't use it,
 * so the door is shut: with row level security on and no rules that let anyone in, it shows nothing.
 * The owner of the tables, which is this server, isn't held back by it.
 */
@Component
public class TableGuard {

    private static final Logger log = LoggerFactory.getLogger(TableGuard.class);

    private static final List<String> TABLES = List.of(
            "users", "habits", "habit_logs", "habit_goals", "habit_pauses", "password_resets", "push_devices", "server_settings");

    private final JdbcTemplate database;

    public TableGuard(JdbcTemplate database) {
        this.database = database;
    }

    @EventListener(ApplicationReadyEvent.class)
    void shutTheDoor() {
        try {
            if (!isPostgres()) return;
            List<String> open = database.queryForList(
                    "select relname from pg_class where relnamespace = current_schema()::regnamespace and relkind = 'r' and not relrowsecurity", String.class);
            for (String table : TABLES) {
                if (open.contains(table)) database.execute("alter table " + table + " enable row level security");
            }
        } catch (DataAccessException e) {
            log.warn("Row level security couldn't be turned on: {}", e.getMostSpecificCause().getMessage());
        }
    }

    private boolean isPostgres() {
        return Boolean.TRUE.equals(database.execute((ConnectionCallback<Boolean>) connection ->
                "PostgreSQL".equals(connection.getMetaData().getDatabaseProductName())));
    }
}
