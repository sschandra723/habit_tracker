package com.habittracker.habit_tracker.dto;

import java.time.LocalDate;

/** Both days included. No "until" means until it's started again. */
public record PauseDTO(LocalDate from, LocalDate until) {}
