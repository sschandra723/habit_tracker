package com.habittracker.habit_tracker.service;

import com.habittracker.habit_tracker.dto.HabitAnalyticsDTO;
import com.habittracker.habit_tracker.entity.Habit;
import com.habittracker.habit_tracker.entity.HabitLog;
import com.habittracker.habit_tracker.repository.HabitLogRepository;
import com.habittracker.habit_tracker.repository.HabitRepository;
import com.habittracker.habit_tracker.util.Constellations;
import com.habittracker.habit_tracker.util.Constellations.Constellation;
import com.habittracker.habit_tracker.util.LocalDays;
import com.habittracker.habit_tracker.util.Schedule;
import com.habittracker.habit_tracker.util.StreakCalculator;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Service
public class HabitLogService {

    private final HabitLogRepository logs;
    private final HabitRepository habits;

    public HabitLogService(HabitLogRepository logs, HabitRepository habits) {
        this.logs = logs;
        this.habits = habits;
    }

    /** Record that a habit was kept on a day. Returns false if it already was. */
    @Transactional
    public boolean keep(Long habitId, String email, LocalDate date) {
        Habit habit = habits.requireOwned(habitId, email);
        if (LocalDays.isInTheFuture(date)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "That day hasn't happened yet");
        }
        if (logs.existsByHabit_IdAndDate(habitId, date)) return false;
        logs.save(new HabitLog(date, true, habit));
        return true;
    }

    /** Take a day back. Does nothing if it wasn't kept. */
    @Transactional
    public void undo(Long habitId, String email, LocalDate date) {
        habits.requireOwned(habitId, email);
        logs.deleteByHabit_IdAndDate(habitId, date);
    }

    @Transactional(readOnly = true)
    public int getStreak(Long habitId, String email, LocalDate today) {
        Habit habit = habits.requireOwned(habitId, email);
        return StreakCalculator.current(keptDays(habitId), Schedule.parse(habit.getSchedule()), today);
    }

    @Transactional(readOnly = true)
    public int getBestStreak(Long habitId, String email, LocalDate today) {
        Habit habit = habits.requireOwned(habitId, email);
        return StreakCalculator.best(keptDays(habitId), Schedule.parse(habit.getSchedule()), today);
    }

    @Transactional(readOnly = true)
    public List<LocalDate> getCalendar(Long habitId, String email) {
        habits.requireOwned(habitId, email);
        return keptDays(habitId);
    }

    /** Days kept in the last seven, today included. */
    @Transactional(readOnly = true)
    public int getWeeklyCompletedDays(Long habitId, String email, LocalDate today) {
        habits.requireOwned(habitId, email);
        return (int) keptDays(habitId).stream()
                .filter(day -> day.isAfter(today.minusDays(7)) && !day.isAfter(today))
                .count();
    }

    @Transactional(readOnly = true)
    public HabitAnalyticsDTO getAnalytics(Long habitId, String email, LocalDate today) {
        Habit habit = habits.requireOwned(habitId, email);
        List<LocalDate> kept = keptDays(habitId);
        int streak = StreakCalculator.current(kept, Schedule.parse(habit.getSchedule()), today);

        List<HabitAnalyticsDTO.DayData> week = new ArrayList<>();
        int keptThisWeek = 0;
        for (LocalDate day = today.minusDays(6); !day.isAfter(today); day = day.plusDays(1)) {
            boolean done = kept.contains(day);
            if (done) keptThisWeek++;
            week.add(new HabitAnalyticsDTO.DayData(day.toString(), day.getDayOfWeek().name().substring(0, 3), done));
        }

        HabitAnalyticsDTO dto = new HabitAnalyticsDTO();
        dto.setHabitId(habitId);
        dto.setName(habit.getName());
        dto.setDescription(habit.getDescription());
        dto.setCurrentStreak(streak);
        dto.setBestStreak(StreakCalculator.best(kept, Schedule.parse(habit.getSchedule()), today));
        dto.setCompletedThisWeek(keptThisWeek);
        dto.setWeeklyPercentage(Math.round(keptThisWeek / 7.0f * 100));
        dto.setWeeklyData(week);
        dto.setConstellation(Constellations.formedBy(streak).map(Constellation::name).orElse(null));
        Constellations.nextAfter(streak).ifPresent(next -> {
            dto.setNextMilestoneDays(next.days());
            dto.setNextMilestoneName(next.name());
        });
        return dto;
    }

    /** Each day once. The first version of the app could save a day twice if its button was pressed twice quickly. */
    private List<LocalDate> keptDays(Long habitId) {
        return logs.findByHabit_IdOrderByDateAsc(habitId).stream().map(HabitLog::getDate).distinct().toList();
    }
}
