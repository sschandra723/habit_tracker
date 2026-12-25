package com.habittracker.habit_tracker.dto;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.List;

/** Which habits should rest, and when. No habits means all of them, no "until" means until they're started again. */
public record PauseRequest(
        List<Long> habits,
        @NotNull(message = "Choose the first day") LocalDate from,
        LocalDate until) {}
