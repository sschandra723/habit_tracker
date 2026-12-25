package com.habittracker.habit_tracker.dto;

import jakarta.validation.constraints.NotBlank;

public record EmailRequest(@NotBlank(message = "Enter your email") String email) {}
