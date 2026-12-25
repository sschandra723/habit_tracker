package com.habittracker.habit_tracker.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** What the browser hands over when someone allows notifications. To forget a device, its endpoint is enough. */
public record PushDeviceRequest(
        @NotBlank @Size(max = 1000) String endpoint,
        @Size(max = 200) String p256dh,
        @Size(max = 100) String auth) {}
