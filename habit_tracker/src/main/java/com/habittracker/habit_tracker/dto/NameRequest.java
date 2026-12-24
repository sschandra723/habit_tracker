package com.habittracker.habit_tracker.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record NameRequest(
        @NotBlank(message = "Enter your name")
        @Size(max = 80, message = "Keep your name under 80 characters")
        String name) {}
