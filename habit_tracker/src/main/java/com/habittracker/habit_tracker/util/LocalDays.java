package com.habittracker.habit_tracker.util;

import java.time.LocalDate;
import java.time.ZoneOffset;

/**
 * Dates come from the browser, because only it knows what "today" is for the person using it.
 * The server runs on UTC, so in India its date is wrong until 5:30 every morning.
 */
public final class LocalDays {

    /** The first time zone to reach a new day. */
    private static final ZoneOffset EARLIEST = ZoneOffset.ofHours(14);

    private LocalDays() {}

    /** True only if the date hasn't started anywhere in the world yet. */
    public static boolean isInTheFuture(LocalDate date) {
        return date.isAfter(LocalDate.now(EARLIEST));
    }

    /** For callers that don't send their own date. */
    public static LocalDate orUtcToday(LocalDate date) {
        return date != null ? date : LocalDate.now(ZoneOffset.UTC);
    }
}
