package com.habittracker.habit_tracker.controller;

import com.habittracker.habit_tracker.dto.PushDeviceRequest;
import com.habittracker.habit_tracker.dto.ReminderRequest;
import com.habittracker.habit_tracker.dto.TokenRequest;
import com.habittracker.habit_tracker.service.AlarmClock;
import com.habittracker.habit_tracker.service.PushSender;
import com.habittracker.habit_tracker.service.ReminderService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class ReminderController {

    private final ReminderService reminders;
    private final PushSender sender;
    private final AlarmClock alarmClock;

    public ReminderController(ReminderService reminders, PushSender sender, AlarmClock alarmClock) {
        this.reminders = reminders;
        this.sender = sender;
        this.alarmClock = alarmClock;
    }

    /** What a browser needs before it can ask for notifications. Open to anyone: the key is a public one. */
    @GetMapping("/api/reminders/options")
    public Map<String, Object> options() {
        return Map.of("key", sender.publicKey(), "onTime", alarmClock.keepsTime());
    }

    @PostMapping("/api/reminders/devices")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void addDevice(@Valid @RequestBody PushDeviceRequest device, Authentication auth) {
        reminders.addDevice(device, auth.getName());
    }

    @PostMapping("/api/reminders/devices/forget")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void forgetDevice(@Valid @RequestBody PushDeviceRequest device, Authentication auth) {
        reminders.forgetDevice(device.endpoint(), auth.getName());
    }

    @PostMapping("/api/reminders/test")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void sendTest(@Valid @RequestBody PushDeviceRequest device, Authentication auth) {
        reminders.sendTest(device.endpoint(), auth.getName());
    }

    /** The button on a notification. The token that came with it says who, which habit and which day. */
    @PostMapping("/api/reminders/keep")
    public Map<String, String> keep(@Valid @RequestBody TokenRequest request) {
        return Map.of("message", reminders.keepFromReminder(request.token()));
    }

    /** Body: { "at": "20:30", "zone": "Asia/Kolkata" } */
    @PutMapping("/api/habits/{id}/reminder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void remind(@PathVariable Long id, @Valid @RequestBody ReminderRequest request, Authentication auth) {
        reminders.remind(id, request, auth.getName());
    }

    @DeleteMapping("/api/habits/{id}/reminder")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void stopReminding(@PathVariable Long id, Authentication auth) {
        reminders.stopReminding(id, auth.getName());
    }
}
