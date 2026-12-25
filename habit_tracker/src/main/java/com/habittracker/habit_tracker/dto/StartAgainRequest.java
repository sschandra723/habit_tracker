package com.habittracker.habit_tracker.dto;

import java.time.LocalDate;
import java.util.List;

/** Which habits should start again today. No habits means all of them. */
public record StartAgainRequest(List<Long> habits, LocalDate today) {}
