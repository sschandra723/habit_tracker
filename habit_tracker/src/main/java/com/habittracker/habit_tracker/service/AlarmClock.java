package com.habittracker.habit_tracker.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Has the database wake this server a few minutes before a reminder is due.
 *
 * A free Render server goes to sleep when nobody uses it, and can't wake itself. The Supabase
 * database never does, and comes with a scheduler (pg_cron) and a way to visit a web address
 * (pg_net). On a database without them reminders still work, but only while the server is awake.
 */
@Component
public class AlarmClock {

    private static final Logger log = LoggerFactory.getLogger(AlarmClock.class);

    /** The server needs a minute or two to start. This looks every five minutes, seven minutes ahead. */
    private static final String WAKE = """
            select net.http_get('%s/api/health') where exists (
              select 1 from habits where remind_at is not null and
                mod(86400 + extract(epoch from remind_at - (now() at time zone remind_zone)::time)::int, 86400) < 420
            )""";

    /** The scheduler writes down every time it runs, and never throws that away itself. */
    private static final String TIDY = "delete from cron.job_run_details where end_time < now() - interval '2 days'";

    private final JdbcTemplate database;
    private final String ownUrl;
    private volatile boolean set = false;

    public AlarmClock(JdbcTemplate database, @Value("${own.url}") String ownUrl) {
        this.database = database;
        this.ownUrl = ownUrl;
    }

    /** True if reminders go out on time even when nobody is using the app: this server never sleeps, or the database wakes it. */
    public boolean keepsTime() {
        return ownUrl.isEmpty() || set;
    }

    @EventListener(ApplicationReadyEvent.class)
    void setInBackground() {
        if (!ownUrl.isEmpty()) Thread.ofVirtual().start(this::set);
    }

    void set() {
        try {
            boolean hasPlaceForExtensions = Boolean.TRUE.equals(database.queryForObject(
                    "select exists (select 1 from pg_namespace where nspname = 'extensions')", Boolean.class));
            database.execute("create extension if not exists pg_cron");
            database.execute("create extension if not exists pg_net" + (hasPlaceForExtensions ? " with schema extensions" : ""));
            schedule("habittracker-wake", "*/5 * * * *", WAKE.formatted(ownUrl.replace("'", "''")));
            schedule("habittracker-tidy", "17 3 * * *", TIDY);
            set = true;
            log.info("The database will wake this server for reminders");
        } catch (DataAccessException e) {
            log.warn("The database can't wake this server, so reminders only go out while it's awake: {}", e.getMostSpecificCause().getMessage());
        }
    }

    /** A job with the same name is replaced. */
    private void schedule(String name, String when, String what) {
        database.queryForObject("select cron.schedule(?, ?, ?)", Long.class, name, when, what);
    }
}
