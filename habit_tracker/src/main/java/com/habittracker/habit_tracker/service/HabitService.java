package com.habittracker.habit_tracker.service;

import com.habittracker.habit_tracker.dto.GoalDTO;
import com.habittracker.habit_tracker.dto.HabitDTO;
import com.habittracker.habit_tracker.entity.Habit;
import com.habittracker.habit_tracker.entity.HabitLog;
import com.habittracker.habit_tracker.entity.User;
import com.habittracker.habit_tracker.repository.HabitLogRepository;
import com.habittracker.habit_tracker.repository.HabitRepository;
import com.habittracker.habit_tracker.util.Constellations;
import com.habittracker.habit_tracker.util.LocalDays;
import com.habittracker.habit_tracker.util.Schedule;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class HabitService {

    private final HabitRepository habits;
    private final HabitLogRepository logs;
    private final UserService userService;

    public HabitService(HabitRepository habits, HabitLogRepository logs, UserService userService) {
        this.habits = habits;
        this.logs = logs;
        this.userService = userService;
    }

    @Transactional
    public HabitDTO createHabit(HabitDTO dto, String email) {
        LocalDate startsOn = LocalDays.orUtcToday(dto.getConstellationStartDate());

        Habit habit = new Habit();
        habit.setUser(userService.requireUser(email));
        habit.setName(dto.getName().trim());
        habit.setDescription(dto.getDescription());
        habit.setSchedule(Schedule.format(dto.getSchedule()));
        habit.setCreatedOn(startsOn);
        if (dto.getTargetConstellation() != null) {
            startGoal(habit, dto.getTargetConstellation(), startsOn);
        }
        return toDto(habits.save(habit), List.of());
    }

    /** Every habit with every day it was kept. The whole app draws from this one response. */
    @Transactional(readOnly = true)
    public List<HabitDTO> getHabitsForUser(String email) {
        User user = userService.requireUser(email);
        List<Habit> mine = habits.findByUser_IdOrderById(user.getId());
        Map<Long, List<LocalDate>> kept = logs.findByHabit_User_IdOrderByDateAsc(user.getId()).stream()
                .collect(Collectors.groupingBy(log -> log.getHabit().getId(),
                        Collectors.mapping(HabitLog::getDate, Collectors.toList())));
        return mine.stream()
                .map(habit -> toDto(habit, kept.getOrDefault(habit.getId(), List.of())))
                .toList();
    }

    /** Anything left out of the request stays as it was. */
    @Transactional
    public HabitDTO updateHabit(Long habitId, HabitDTO dto, String email) {
        Habit habit = habits.requireOwned(habitId, email);
        habit.setName(dto.getName().trim());
        if (dto.getDescription() != null) habit.setDescription(dto.getDescription());
        if (dto.getSchedule() != null) habit.setSchedule(Schedule.format(dto.getSchedule()));
        return toDto(habits.save(habit), keptDays(habitId));
    }

    @Transactional
    public HabitDTO setConstellation(Long habitId, GoalDTO goal, String email) {
        Habit habit = habits.requireOwned(habitId, email);
        startGoal(habit, goal.constellation(), LocalDays.orUtcToday(goal.startedOn()));
        return toDto(habits.save(habit), keptDays(habitId));
    }

    /** Delete the habit and every day logged for it. */
    @Transactional
    public void deleteHabit(Long habitId, String email) {
        Habit habit = habits.requireOwned(habitId, email);
        logs.deleteAllForHabit(habitId);
        habits.delete(habit);
    }

    private static void startGoal(Habit habit, String constellation, LocalDate startsOn) {
        if (!Constellations.exists(constellation)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "There's no constellation called " + constellation);
        }
        // Tomorrow is allowed: if today already counted towards the last goal, the next one starts the day after.
        if (LocalDays.isInTheFuture(startsOn.minusDays(1))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "A constellation can start tomorrow at the latest");
        }
        habit.startGoal(constellation, startsOn);
    }

    private List<LocalDate> keptDays(Long habitId) {
        return logs.findByHabit_IdOrderByDateAsc(habitId).stream().map(HabitLog::getDate).toList();
    }

    private static HabitDTO toDto(Habit habit, List<LocalDate> kept) {
        HabitDTO dto = new HabitDTO();
        dto.setId(habit.getId());
        dto.setName(habit.getName());
        dto.setDescription(habit.getDescription());
        dto.setUserId(habit.getUser().getId());
        dto.setSchedule(Schedule.toIsoDays(habit.getSchedule()));
        dto.setCreatedOn(habit.getCreatedOn());
        dto.setTargetConstellation(habit.getTargetConstellation());
        dto.setConstellationStartDate(habit.getConstellationStartDate());
        dto.setGoals(habit.goalHistory().stream()
                .map(goal -> new GoalDTO(goal.getConstellation(), goal.getStartedOn()))
                .toList());
        dto.setCompletedDates(kept.stream().distinct().toList()); // the first version could save a day twice
        return dto;
    }
}
