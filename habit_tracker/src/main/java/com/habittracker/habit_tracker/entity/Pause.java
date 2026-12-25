package com.habittracker.habit_tracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.time.LocalDate;
import java.util.Objects;

/** Days a habit rests, both ends included. Without an end it rests until it's started again. */
@Embeddable
public class Pause {

    @Column(name = "from_day", nullable = false)
    private LocalDate from;

    @Column(name = "until_day")
    private LocalDate until;

    protected Pause() {} // for JPA

    public Pause(LocalDate from, LocalDate until) {
        this.from = from;
        this.until = until;
    }

    public LocalDate getFrom() { return from; }
    public LocalDate getUntil() { return until; }

    public boolean covers(LocalDate day) {
        return !day.isBefore(from) && (until == null || !day.isAfter(until));
    }

    boolean overlaps(Pause other) {
        return (until == null || !other.from.isAfter(until)) && (other.until == null || !from.isAfter(other.until));
    }

    @Override
    public boolean equals(Object other) {
        return other instanceof Pause pause && Objects.equals(from, pause.from) && Objects.equals(until, pause.until);
    }

    @Override
    public int hashCode() {
        return Objects.hash(from, until);
    }
}
