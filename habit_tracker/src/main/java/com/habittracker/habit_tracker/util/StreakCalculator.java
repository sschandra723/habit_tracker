package com.habittracker.habit_tracker.util;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Collection;
import java.util.NavigableSet;
import java.util.Set;
import java.util.TreeSet;

/**
 * The streak rules, kept free of Spring so they can be tested on their own.
 *
 * - Today never breaks a streak. Until the day is over it just hasn't been kept yet.
 * - Days the habit isn't due are skipped, but still count if they were kept.
 * - Any other missed day ends the streak.
 *
 * The frontend follows the same rules in src/lib/streaks.js, and both are tested against
 * src/test/resources/streak-cases.json.
 */
public final class StreakCalculator {

    private StreakCalculator() {}

    /** Days kept in the streak that is still alive. */
    public static int current(Collection<LocalDate> kept, Set<DayOfWeek> schedule, LocalDate today) {
        NavigableSet<LocalDate> days = upTo(today, kept);
        if (days.isEmpty()) return 0;

        int streak = 0;
        LocalDate first = days.first();
        for (LocalDate day = today; !day.isBefore(first); day = day.minusDays(1)) {
            if (days.contains(day)) streak++;
            else if (breaksStreak(day, schedule, today)) break;
        }
        return streak;
    }

    /** Days kept in the longest streak so far. */
    public static int best(Collection<LocalDate> kept, Set<DayOfWeek> schedule, LocalDate today) {
        NavigableSet<LocalDate> days = upTo(today, kept);
        if (days.isEmpty()) return 0;

        int best = 0;
        int streak = 0;
        for (LocalDate day = days.first(); !day.isAfter(today); day = day.plusDays(1)) {
            if (days.contains(day)) best = Math.max(best, ++streak);
            else if (breaksStreak(day, schedule, today)) streak = 0;
        }
        return best;
    }

    private static boolean breaksStreak(LocalDate missed, Set<DayOfWeek> schedule, LocalDate today) {
        return !missed.equals(today) && Schedule.isDue(missed, schedule);
    }

    private static NavigableSet<LocalDate> upTo(LocalDate today, Collection<LocalDate> kept) {
        return new TreeSet<>(kept).headSet(today, true);
    }
}
