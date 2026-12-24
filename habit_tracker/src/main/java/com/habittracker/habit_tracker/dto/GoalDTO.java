package com.habittracker.habit_tracker.dto;

import jakarta.validation.constraints.NotBlank;

import java.time.LocalDate;

/** A constellation and the first day that counts towards it. In requests the day is optional and defaults to today. */
public record GoalDTO(
        @NotBlank(message = "Choose a constellation") String constellation,
        LocalDate startedOn) {}
