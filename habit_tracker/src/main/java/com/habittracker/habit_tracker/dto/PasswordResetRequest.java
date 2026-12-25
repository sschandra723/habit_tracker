package com.habittracker.habit_tracker.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PasswordResetRequest(
        @NotBlank(message = "Open the link from the email again") String token,

        @NotBlank(message = "Choose a new password")
        @Size(min = 8, max = 72, message = "Use between 8 and 72 characters for your password")
        String password) {}
