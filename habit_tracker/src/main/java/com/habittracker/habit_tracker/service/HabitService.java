package com.habittracker.habit_tracker.service;

import com.habittracker.habit_tracker.dto.GoalDTO;
import com.habittracker.habit_tracker.dto.HabitDTO;
import com.habittracker.habit_tracker.dto.PauseDTO;
import com.habittracker.habit_tracker.dto.PauseRequest;
import com.habittracker.habit_tracker.dto.StartAgainRequest;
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
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Consumer;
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
        setCounting(habit, dto);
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
        Map<Long, List<HabitLog>> days = logs.findByHabit_User_IdOrderByDateAsc(user.getId()).stream()
                .collect(Collectors.groupingBy(log -> log.getHabit().getId()));
        return mine.stream()
                .map(habit -> toDto(habit, days.getOrDefault(habit.getId(), List.of())))
                .toList();
    }

    /** Anything left out of the request stays as it was. */
    @Transactional
    public HabitDTO updateHabit(Long habitId, HabitDTO dto, String email) {
        Habit habit = habits.requireOwned(habitId, email);
        habit.setName(dto.getName().trim());
        if (dto.getDescription() != null) habit.setDescription(dto.getDescription());
        if (dto.getSchedule() != null) habit.setSchedule(Schedule.format(dto.getSchedule()));
        if (dto.getTarget() != null) setCounting(habit, dto);
        return toDto(habits.save(habit), daysOf(habitId));
    }

    @Transactional
    public HabitDTO setConstellation(Long habitId, GoalDTO goal, String email) {
        Habit habit = habits.requireOwned(habitId, email);
        startGoal(habit, goal.constellation(), LocalDays.orUtcToday(goal.startedOn()));
        return toDto(habits.save(habit), daysOf(habitId));
    }

    /** Let habits rest without breaking their streaks. Answers with the ones that changed. */
    @Transactional
    public List<HabitDTO> pause(PauseRequest request, String email) {
        if (request.until() != null && request.until().isBefore(request.from())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The last day can't be before the first");
        }
        return change(request.habits(), email, habit -> habit.pause(request.from(), request.until()));
    }

    @Transactional
    public List<HabitDTO> startAgain(StartAgainRequest request, String email) {
        LocalDate today = LocalDays.orUtcToday(request.today());
        return change(request.habits(), email, habit -> habit.startAgain(today));
    }

    /** @param ids which habits, or none for all of them */
    private List<HabitDTO> change(List<Long> ids, String email, Consumer<Habit> edit) {
        List<Habit> chosen = ids == null || ids.isEmpty()
                ? habits.findByUser_IdOrderById(userService.requireUser(email).getId())
                : ids.stream().distinct().map(id -> habits.requireOwned(id, email)).toList();
        chosen.forEach(edit);
        return habits.saveAll(chosen).stream().map(habit -> toDto(habit, daysOf(habit.getId()))).toList();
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

    /** Counting to one is the same as not counting. */
    private static void setCounting(Habit habit, HabitDTO dto) {
        boolean counted = dto.getTarget() != null && dto.getTarget() > 1;
        habit.setDailyTarget(counted ? dto.getTarget() : null);
        habit.setUnit(counted && dto.getUnit() != null && !dto.getUnit().isBlank() ? dto.getUnit().trim() : null);
        habit.setStep(counted && dto.getStep() != null && dto.getStep() > 1 ? Math.min(dto.getStep(), dto.getTarget()) : null);
    }

    private List<HabitLog> daysOf(Long habitId) {
        return logs.findByHabit_IdOrderByDateAsc(habitId);
    }

    private static HabitDTO toDto(Habit habit, List<HabitLog> days) {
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
        dto.setCompletedDates(days.stream().filter(HabitLog::isCompleted).map(HabitLog::getDate)
                .distinct().toList()); // the first version could save a day twice
        dto.setTarget(habit.getDailyTarget());
        dto.setUnit(habit.getUnit());
        dto.setStep(habit.getStep());
        dto.setAmounts(days.stream().filter(log -> log.getAmount() != null)
                .collect(Collectors.toMap(HabitLog::getDate, HabitLog::getAmount, Math::max, TreeMap::new)));
        dto.setPauses(habit.getPauses().stream().map(pause -> new PauseDTO(pause.getFrom(), pause.getUntil()))
                .sorted(Comparator.comparing(PauseDTO::from)).toList());
        dto.setRemindAt(habit.getRemindAt() == null ? null : habit.getRemindAt().toString());
        dto.setRemindZone(habit.getRemindZone());
        return dto;
    }
}
