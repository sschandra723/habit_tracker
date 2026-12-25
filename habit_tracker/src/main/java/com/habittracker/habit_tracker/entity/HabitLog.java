package com.habittracker.habit_tracker.entity;

import jakarta.persistence.Entity;
import jakarta.persistence.ForeignKey;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDate;

/** One day of a habit: kept, or on the way there if it's one that is counted. */
@Entity
@Table(name = "habit_logs",
        uniqueConstraints = @UniqueConstraint(name = "uk_habit_logs_habit_date", columnNames = {"habit_id", "date"}))
public class HabitLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private LocalDate date;

    private boolean completed;

    /** How much was done, for habits that are counted. */
    private Integer amount;

    @ManyToOne
    @JoinColumn(name = "habit_id",
            foreignKey = @ForeignKey(name = "fk_habit_logs_habit"))
    private Habit habit;

    public HabitLog() {}

    public HabitLog(LocalDate date, boolean completed, Habit habit) {
        this.date      = date;
        this.completed = completed;
        this.habit     = habit;
    }

    public Long      getId()                         { return id; }
    public LocalDate getDate()                       { return date; }
    public void      setDate(LocalDate date)         { this.date = date; }
    public boolean   isCompleted()                   { return completed; }
    public void      setCompleted(boolean completed) { this.completed = completed; }
    public Integer   getAmount()                     { return amount; }
    public void      setAmount(Integer amount)       { this.amount = amount; }
    public Habit     getHabit()                      { return habit; }
    public void      setHabit(Habit habit)           { this.habit = habit; }
}
