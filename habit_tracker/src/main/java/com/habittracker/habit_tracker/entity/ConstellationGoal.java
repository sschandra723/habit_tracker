package com.habittracker.habit_tracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.time.LocalDate;
import java.util.Objects;

/** A constellation a habit worked towards, and the first day that counted. */
@Embeddable
public class ConstellationGoal {

    @Column(name = "constellation", nullable = false)
    private String constellation;

    @Column(name = "started_on", nullable = false)
    private LocalDate startedOn;

    protected ConstellationGoal() {} // for JPA

    public ConstellationGoal(String constellation, LocalDate startedOn) {
        this.constellation = constellation;
        this.startedOn = startedOn;
    }

    public String getConstellation() { return constellation; }
    public LocalDate getStartedOn() { return startedOn; }

    @Override
    public boolean equals(Object other) {
        return other instanceof ConstellationGoal goal
                && Objects.equals(constellation, goal.constellation)
                && Objects.equals(startedOn, goal.startedOn);
    }

    @Override
    public int hashCode() {
        return Objects.hash(constellation, startedOn);
    }
}
