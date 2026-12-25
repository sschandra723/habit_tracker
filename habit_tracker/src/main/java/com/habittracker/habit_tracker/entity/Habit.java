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
import com.habittracker.habit_tracker.util.Schedule;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDate;
import java.time.LocalTime;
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

    // For habits that are counted: how much makes a day, of what, and how much each press adds.
    // Null for a habit that's simply kept or not.
    private Integer dailyTarget;
    private String unit;
    @Column(name = "press_adds")
    private Integer step;

    // When to remind them, on the clock where they live, and the last day that was done
    private LocalTime remindAt;
    private String remindZone;
    private LocalDate remindedOn;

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

    @ElementCollection
    @CollectionTable(name = "habit_pauses", joinColumns = @JoinColumn(name = "habit_id"))
    @Setter(AccessLevel.NONE)
    private List<Pause> pauses = new ArrayList<>();

    @ManyToOne
    @JoinColumn(name = "user_id")
    private User user;

    /** Due on its weekdays, unless it's resting. */
    public boolean isDue(LocalDate day) {
        return Schedule.isDue(day, Schedule.parse(schedule)) && pauses.stream().noneMatch(pause -> pause.covers(day));
    }

    /** How much makes a day. One for a habit that isn't counted. */
    public int amountForADay() {
        return dailyTarget == null ? 1 : dailyTarget;
    }

    /** Rest on these days. Where that overlaps an earlier choice, the latest one wins. */
    public void pause(LocalDate from, LocalDate until) {
        Pause latest = new Pause(from, until);
        List<Pause> all = new ArrayList<>();
        for (Pause earlier : pauses) {
            if (!earlier.overlaps(latest)) all.add(earlier);
            else if (earlier.getFrom().isBefore(from)) all.add(new Pause(earlier.getFrom(), from.minusDays(1)));
        }
        all.add(latest);
        all.sort(Comparator.comparing(Pause::getFrom));

        // Pauses that follow each other without a gap are really one
        List<Pause> joined = new ArrayList<>();
        for (Pause next : all) {
            Pause last = joined.isEmpty() ? null : joined.getLast();
            if (last != null && last.getUntil() != null && last.getUntil().plusDays(1).equals(next.getFrom())) {
                joined.set(joined.size() - 1, new Pause(last.getFrom(), next.getUntil()));
            } else {
                joined.add(next);
            }
        }
        replacePauses(joined);
    }

    /** End the pause it's in, or call off the next one if it isn't in one. Today is a normal day again. */
    public void startAgain(LocalDate today) {
        pauses.stream()
                .filter(pause -> pause.getUntil() == null || !pause.getUntil().isBefore(today))
                .min(Comparator.comparing(Pause::getFrom))
                .ifPresent(current -> {
                    List<Pause> rest = new ArrayList<>(pauses);
                    rest.remove(current);
                    if (current.getFrom().isBefore(today)) rest.add(new Pause(current.getFrom(), today.minusDays(1)));
                    replacePauses(rest);
                });
    }

    private void replacePauses(List<Pause> next) {
        pauses.clear();
        pauses.addAll(next);
    }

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
