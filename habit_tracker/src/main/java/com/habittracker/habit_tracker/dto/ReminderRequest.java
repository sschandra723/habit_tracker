package com.habittracker.habit_tracker.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalTime;

/** A time on their own clock, and where that clock is, such as "Asia/Kolkata" */
public record ReminderRequest(@NotNull(message = "Choose a time") LocalTime at, @NotBlank String zone) {}
