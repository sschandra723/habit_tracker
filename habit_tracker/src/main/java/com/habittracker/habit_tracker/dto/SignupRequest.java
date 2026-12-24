package com.habittracker.habit_tracker.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Exactly what signup accepts. Never bind a request body to the User entity: a client could
 * then send an "id", and saving would overwrite that user's account.
 */
public record SignupRequest(
        @NotBlank(message = "Enter your name")
        @Size(max = 80, message = "Keep your name under 80 characters")
        String name,

        @NotBlank(message = "Enter your email")
        @Email(message = "That email address doesn't look right")
        String email,

        @NotBlank(message = "Choose a password")
        @Size(min = 8, max = 72, message = "Use between 8 and 72 characters for your password")
        String password) {}
