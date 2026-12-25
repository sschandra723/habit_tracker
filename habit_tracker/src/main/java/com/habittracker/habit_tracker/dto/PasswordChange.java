package com.habittracker.habit_tracker.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PasswordChange(
        @NotBlank(message = "Enter your current password") String current,

        @NotBlank(message = "Choose a new password")
        @Size(min = 8, max = 72, message = "Use between 8 and 72 characters for your password")
        String password) {}
