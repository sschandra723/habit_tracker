package com.habittracker.habit_tracker.util;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Collection;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Which weekdays a habit is due on.
 *
 * Stored as ISO day numbers, so "1,3,5" is Monday, Wednesday and Friday. Null means every day,
 * which is also what habits created before schedules existed have.
 */
public final class Schedule {

    private Schedule() {}

    public static Set<DayOfWeek> parse(String stored) {
        if (stored == null || stored.isBlank()) return EnumSet.allOf(DayOfWeek.class);
        Set<DayOfWeek> days = EnumSet.noneOf(DayOfWeek.class);
        for (String part : stored.split(",")) days.add(DayOfWeek.of(Integer.parseInt(part.trim())));
        return days;
    }

    /** Null, an empty list and all seven days all mean "every day". */
    public static String format(Collection<Integer> isoDays) {
        if (isoDays == null || isoDays.isEmpty()) return null;
        Set<DayOfWeek> days = EnumSet.noneOf(DayOfWeek.class);
        for (int day : isoDays) days.add(DayOfWeek.of(day));
        if (days.size() == 7) return null;
        return days.stream().map(day -> String.valueOf(day.getValue())).collect(Collectors.joining(","));
    }

    public static List<Integer> toIsoDays(String stored) {
        return parse(stored).stream().map(DayOfWeek::getValue).toList();
    }

    public static boolean isDue(LocalDate date, Set<DayOfWeek> schedule) {
        return schedule.contains(date.getDayOfWeek());
    }
}
