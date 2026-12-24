package com.habittracker.habit_tracker.entity;

import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

@Entity
@Table(name = "habits")
@Getter
@Setter
public class Habit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;
    private String description;

    /** Weekdays the habit is due, in the format Schedule reads. Null means every day. */
    @Column(name = "schedule_days")
    private String schedule;

    private LocalDate createdOn;

    // The constellation being worked towards now. Repeated in the goals list below,
    // except for habits saved before that list existed.
    @Setter(AccessLevel.NONE)
    private String targetConstellation;
    @Setter(AccessLevel.NONE)
    private LocalDate constellationStartDate;

    @ElementCollection
    @CollectionTable(name = "habit_goals", joinColumns = @JoinColumn(name = "habit_id"))
    @Getter(AccessLevel.NONE)
    @Setter(AccessLevel.NONE)
    private List<ConstellationGoal> goals = new ArrayList<>();

    @ManyToOne
    @JoinColumn(name = "user_id")
    private User user;

    /**
     * Every constellation this habit has worked towards, oldest first. A day counts towards
     * whichever goal was current on that day, so a finished constellation stays finished
     * after the next one is chosen.
     */
    public List<ConstellationGoal> goalHistory() {
        if (goals.isEmpty() && targetConstellation != null && constellationStartDate != null) {
            return List.of(new ConstellationGoal(targetConstellation, constellationStartDate));
        }
        return goals.stream().sorted(Comparator.comparing(ConstellationGoal::getStartedOn)).toList();
    }

    /** Work towards this constellation from the given day. Replaces any goal that would start on or after it. */
    public void startGoal(String constellation, LocalDate startedOn) {
        List<ConstellationGoal> history = new ArrayList<>(goalHistory());
        history.removeIf(goal -> !goal.getStartedOn().isBefore(startedOn));
        history.add(new ConstellationGoal(constellation, startedOn));

        goals.clear();
        goals.addAll(history);
        targetConstellation = constellation;
        constellationStartDate = startedOn;
    }
}
