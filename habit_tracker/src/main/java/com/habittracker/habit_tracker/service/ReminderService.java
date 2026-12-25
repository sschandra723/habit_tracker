package com.habittracker.habit_tracker.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.habittracker.habit_tracker.dto.PushDeviceRequest;
import com.habittracker.habit_tracker.dto.ReminderRequest;
import com.habittracker.habit_tracker.entity.Habit;
import com.habittracker.habit_tracker.entity.HabitLog;
import com.habittracker.habit_tracker.entity.PushDevice;
import com.habittracker.habit_tracker.repository.HabitLogRepository;
import com.habittracker.habit_tracker.repository.HabitRepository;
import com.habittracker.habit_tracker.repository.PushDeviceRepository;
import com.habittracker.habit_tracker.util.JwtUtil;
import com.habittracker.habit_tracker.util.StreakCalculator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.time.DateTimeException;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Reminds people at the time they chose, on every device where they allowed it, unless the habit
 * has been kept already or isn't due that day.
 */
@Service
public class ReminderService {

    private static final Logger log = LoggerFactory.getLogger(ReminderService.class);

    /** If the server was asleep or being updated, a reminder this late still makes sense. */
    private static final Duration LATE = Duration.ofHours(2);

    private record Delivery(List<PushDevice> devices, String message, String topic) {}

    private final HabitRepository habits;
    private final HabitLogRepository logs;
    private final HabitLogService habitLogService;
    private final PushDeviceRepository devices;
    private final UserService userService;
    private final PushSender sender;
    private final JwtUtil jwtUtil;
    private final ObjectMapper json;
    private final TransactionTemplate transaction;
    private final String ownUrl;

    public ReminderService(HabitRepository habits, HabitLogRepository logs, HabitLogService habitLogService, PushDeviceRepository devices,
                           UserService userService, PushSender sender, JwtUtil jwtUtil, ObjectMapper json, TransactionTemplate transaction,
                           @Value("${own.url}") String ownUrl) {
        this.habits = habits;
        this.logs = logs;
        this.habitLogService = habitLogService;
        this.devices = devices;
        this.userService = userService;
        this.sender = sender;
        this.jwtUtil = jwtUtil;
        this.json = json;
        this.transaction = transaction;
        this.ownUrl = ownUrl;
    }

    // ── Choosing ─────────────────────────────────────────────────────────────

    @Transactional
    public void remind(Long habitId, ReminderRequest request, String email) {
        Habit habit = habits.requireOwned(habitId, email);
        ZonedDateTime there;
        try {
            there = Instant.now().atZone(ZoneId.of(request.zone()));
        } catch (DateTimeException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The server doesn't know that time zone");
        }
        habit.setRemindAt(request.at().truncatedTo(ChronoUnit.MINUTES));
        habit.setRemindZone(request.zone());
        // If that time has passed today, the first reminder is tomorrow's
        habit.setRemindedOn(there.toLocalTime().isBefore(habit.getRemindAt()) ? null : there.toLocalDate());
    }

    @Transactional
    public void stopReminding(Long habitId, String email) {
        Habit habit = habits.requireOwned(habitId, email);
        habit.setRemindAt(null);
        habit.setRemindZone(null);
        habit.setRemindedOn(null);
    }

    /** The same browser can be used by someone else later, so a device always belongs to whoever allowed it last. */
    @Transactional
    public void addDevice(PushDeviceRequest request, String email) {
        if (!sender.isKnownService(request.endpoint()) || !sender.areUsableKeys(request.p256dh(), request.auth())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "This browser's notifications aren't supported");
        }
        PushDevice device = devices.findByEndpoint(request.endpoint()).orElseGet(PushDevice::new);
        device.setUser(userService.requireUser(email));
        device.setEndpoint(request.endpoint());
        device.setP256dh(request.p256dh());
        device.setAuth(request.auth());
        devices.save(device);
    }

    @Transactional
    public void forgetDevice(String endpoint, String email) {
        mine(endpoint, email).ifPresent(devices::delete);
    }

    /** Show something at once, so they know it works. */
    public void sendTest(String endpoint, String email) {
        PushDevice device = transaction.execute(status -> mine(endpoint, email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Allow notifications on this device first")));
        sender.send(device, write(Map.of("title", "Reminders are on", "body", "This is what they'll look like.", "url", "/dashboard", "tag", "test")), "test");
    }

    private Optional<PushDevice> mine(String endpoint, String email) {
        return devices.findByEndpoint(endpoint).filter(device -> device.getUser().getEmail().equals(email));
    }

    // ── Sending ──────────────────────────────────────────────────────────────

    @Scheduled(initialDelay = 4_000, fixedDelay = 20_000)
    public void sendDue() {
        sendDue(Instant.now());
    }

    public void sendDue(Instant now) {
        for (Long habitId : habits.findIdsWithReminder()) {
            try {
                Delivery delivery = transaction.execute(status -> prepare(habitId, now));
                if (delivery != null) delivery.devices().forEach(device -> sender.send(device, delivery.message(), delivery.topic()));
            } catch (RuntimeException e) {
                log.warn("The reminder for habit {} failed", habitId, e); // and carry on with everyone else's
            }
        }
    }

    /** Null if there's nothing to send now. */
    private Delivery prepare(Long habitId, Instant now) {
        Habit habit = habits.findById(habitId).orElse(null);
        if (habit == null || habit.getRemindAt() == null) return null;
        ZonedDateTime there = now.atZone(ZoneId.of(habit.getRemindZone()));
        LocalDate today = there.toLocalDate();
        LocalTime at = habit.getRemindAt();
        Duration since = Duration.between(at, there.toLocalTime());
        if (today.equals(habit.getRemindedOn()) || since.isNegative() || since.compareTo(LATE) > 0) return null;

        // While a new version takes over, two servers run side by side. Only the one that gets to write this down sends it.
        if (habits.markReminded(habitId, today) == 0) return null;

        List<HabitLog> days = logs.findByHabit_IdOrderByDateAsc(habitId);
        boolean kept = days.stream().anyMatch(day -> day.isCompleted() && day.getDate().equals(today));
        List<PushDevice> theirs = devices.findByUser_Id(habit.getUser().getId());
        if (kept || !habit.isDue(today) || theirs.isEmpty()) return null;

        Map<String, String> message = new LinkedHashMap<>();
        message.put("title", habit.getName());
        message.put("body", encouragement(habit, days, today));
        message.put("url", "/habit/" + habitId);
        message.put("tag", "habit-" + habitId);
        if (!ownUrl.isEmpty()) {
            message.put("keepAt", ownUrl + "/api/reminders/keep");
            message.put("keepToken", jwtUtil.generateKeepToken(habit.getUser().getEmail(), habitId, today));
            message.put("keepLabel", habit.getDailyTarget() == null ? "Done" : "Add " + stepOf(habit));
        }
        return new Delivery(theirs, write(message), "habit-" + habitId);
    }

    private static String encouragement(Habit habit, List<HabitLog> days, LocalDate today) {
        if (habit.getDailyTarget() != null) {
            int amount = days.stream().filter(day -> day.getDate().equals(today) && day.getAmount() != null).mapToInt(HabitLog::getAmount).max().orElse(0);
            if (amount > 0) return progress(habit, amount) + " so far today.";
        }
        List<LocalDate> kept = days.stream().filter(HabitLog::isCompleted).map(HabitLog::getDate).toList();
        int streak = StreakCalculator.current(kept, habit::isDue, today);
        return streak > 1 ? "You've kept it " + streak + " days in a row. Today is still open." : "Today is still open.";
    }

    private static String progress(Habit habit, int amount) {
        return amount + " of " + habit.getDailyTarget() + (habit.getUnit() == null ? "" : " " + habit.getUnit());
    }

    private static int stepOf(Habit habit) {
        return habit.getStep() == null ? 1 : habit.getStep();
    }

    // ── The button on a reminder ─────────────────────────────────────────────

    /** Keep the day a reminder was about, without opening the app. Answers with what to show. */
    @Transactional
    public String keepFromReminder(String token) {
        JwtUtil.Keeping keeping = jwtUtil.keepingFromToken(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "This reminder is too old. Open the app instead."));
        Habit habit = habits.requireOwned(keeping.habitId(), keeping.email());
        if (habit.getDailyTarget() == null) {
            habitLogService.keep(habit.getId(), keeping.email(), keeping.day(), null);
            return "Kept. Another star is lit.";
        }
        int before = logs.findByHabit_IdAndDate(habit.getId(), keeping.day()).stream()
                .filter(day -> day.getAmount() != null).mapToInt(HabitLog::getAmount).max().orElse(0);
        int after = before + stepOf(habit);
        habitLogService.keep(habit.getId(), keeping.email(), keeping.day(), after);
        return progress(habit, after) + (before < habit.getDailyTarget() && after >= habit.getDailyTarget() ? ". Another star is lit." : " today.");
    }

    private String write(Map<String, String> message) {
        try {
            return json.writeValueAsString(message);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }
}
