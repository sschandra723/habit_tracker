package com.habittracker.habit_tracker.controller;

import com.habittracker.habit_tracker.dto.HabitAnalyticsDTO;
import com.habittracker.habit_tracker.service.HabitLogService;
import com.habittracker.habit_tracker.util.Constellations;
import com.habittracker.habit_tracker.util.Constellations.Constellation;
import com.habittracker.habit_tracker.util.LocalDays;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * The days a habit was kept. Every method passes the signed-in user on, so the service can
 * check the habit is theirs.
 *
 * "today" is the caller's local date (YYYY-MM-DD). Without it the server falls back to UTC.
 */
@RestController
@RequestMapping("/api/logs")
public class HabitLogController {

    private final HabitLogService habitLogService;

    public HabitLogController(HabitLogService habitLogService) {
        this.habitLogService = habitLogService;
    }

    /**
     * Keep a day. Safe to repeat. For habits that are counted, "amount" is how much was done so far
     * that day: the total, so that sending it twice changes nothing.
     */
    @PutMapping("/{habitId}/days/{date}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void keep(@PathVariable Long habitId,
                     @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                     @RequestParam(required = false) @Min(0) @Max(1_000_000) Integer amount,
                     Authentication auth) {
        try {
            habitLogService.keep(habitId, auth.getName(), date, amount);
        } catch (DataIntegrityViolationException savedAtTheSameMoment) {
            // Another device was first to save this day. It exists now, so this time it's a change.
            habitLogService.keep(habitId, auth.getName(), date, amount);
        }
    }

    /** Take a day back. Safe to repeat. */
    @DeleteMapping("/{habitId}/days/{date}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void undo(@PathVariable Long habitId,
                     @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                     Authentication auth) {
        habitLogService.undo(habitId, auth.getName(), date);
    }

    @PostMapping("/{habitId}/mark")
    public Map<String, String> markToday(@PathVariable Long habitId,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate today,
                                         Authentication auth) {
        boolean added = habitLogService.keep(habitId, auth.getName(), LocalDays.orUtcToday(today), null);
        return Map.of("message", added ? "Habit marked!" : "Already marked today");
    }

    @GetMapping("/{habitId}/streak")
    public Map<String, Object> getStreak(@PathVariable Long habitId,
                                         @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate today,
                                         Authentication auth) {
        int streak = habitLogService.getStreak(habitId, auth.getName(), LocalDays.orUtcToday(today));
        Map<String, Object> body = new HashMap<>(); // not Map.of, because the constellation can be null
        body.put("habitId", habitId);
        body.put("streak", streak);
        body.put("constellation", Constellations.formedBy(streak).map(Constellation::name).orElse(null));
        return body;
    }

    @GetMapping("/{habitId}/longest-streak")
    public Map<String, Integer> getLongestStreak(@PathVariable Long habitId,
                                                 @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate today,
                                                 Authentication auth) {
        return Map.of("Streak", habitLogService.getBestStreak(habitId, auth.getName(), LocalDays.orUtcToday(today)));
    }

    @GetMapping("/{habitId}/calendar")
    public List<LocalDate> getCalendar(@PathVariable Long habitId, Authentication auth) {
        return habitLogService.getCalendar(habitId, auth.getName());
    }

    @GetMapping("/{habitId}/weekly")
    public Map<String, Integer> getWeekly(@PathVariable Long habitId,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate today,
                                          Authentication auth) {
        return Map.of(
                "totalDays", 7,
                "completedDays", habitLogService.getWeeklyCompletedDays(habitId, auth.getName(), LocalDays.orUtcToday(today)));
    }

    @GetMapping("/{habitId}/analytics")
    public HabitAnalyticsDTO getAnalytics(@PathVariable Long habitId,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate today,
                                          Authentication auth) {
        return habitLogService.getAnalytics(habitId, auth.getName(), LocalDays.orUtcToday(today));
    }
}
