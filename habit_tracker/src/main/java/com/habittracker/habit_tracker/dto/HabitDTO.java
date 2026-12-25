package com.habittracker.habit_tracker.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public class HabitDTO {

    private Long id;

    @NotBlank(message = "Give the habit a name")
    @Size(max = 100, message = "Keep the name under 100 characters")
    private String name;

    @Size(max = 255, message = "Keep the note under 255 characters")
    private String description;

    private Long userId;

    /** ISO weekdays the habit is due, 1 for Monday to 7 for Sunday. Leave out when updating to keep the current ones. */
    private List<@NotNull @Min(1) @Max(7) Integer> schedule;

    private LocalDate createdOn;

    /** How much makes a day, for a habit that's counted. One turns counting off. Leave out when updating to keep it. */
    @Min(value = 1, message = "Count to at least 1")
    @Max(value = 100_000, message = "Count to 100,000 at most")
    private Integer target;

    @Size(max = 30, message = "Keep it under 30 characters")
    private String unit;

    /** How much each press adds */
    @Min(1) @Max(100_000)
    private Integer step;

    /** The constellation being worked towards now, and the first day that counts towards it. */
    private String targetConstellation;
    private LocalDate constellationStartDate;

    // Only ever sent by the server
    private List<GoalDTO> goals;
    private List<LocalDate> completedDates;
    private Map<LocalDate, Integer> amounts;
    private List<PauseDTO> pauses;
    private String remindAt;
    private String remindZone;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public List<Integer> getSchedule() { return schedule; }
    public void setSchedule(List<Integer> schedule) { this.schedule = schedule; }

    public LocalDate getCreatedOn() { return createdOn; }
    public void setCreatedOn(LocalDate createdOn) { this.createdOn = createdOn; }

    public String getTargetConstellation() { return targetConstellation; }
    public void setTargetConstellation(String targetConstellation) { this.targetConstellation = targetConstellation; }

    public LocalDate getConstellationStartDate() { return constellationStartDate; }
    public void setConstellationStartDate(LocalDate constellationStartDate) { this.constellationStartDate = constellationStartDate; }

    public List<GoalDTO> getGoals() { return goals; }
    public void setGoals(List<GoalDTO> goals) { this.goals = goals; }

    public List<LocalDate> getCompletedDates() { return completedDates; }
    public void setCompletedDates(List<LocalDate> completedDates) { this.completedDates = completedDates; }

    public Integer getTarget() { return target; }
    public void setTarget(Integer target) { this.target = target; }

    public String getUnit() { return unit; }
    public void setUnit(String unit) { this.unit = unit; }

    public Integer getStep() { return step; }
    public void setStep(Integer step) { this.step = step; }

    public Map<LocalDate, Integer> getAmounts() { return amounts; }
    public void setAmounts(Map<LocalDate, Integer> amounts) { this.amounts = amounts; }

    public List<PauseDTO> getPauses() { return pauses; }
    public void setPauses(List<PauseDTO> pauses) { this.pauses = pauses; }

    public String getRemindAt() { return remindAt; }
    public void setRemindAt(String remindAt) { this.remindAt = remindAt; }

    public String getRemindZone() { return remindZone; }
    public void setRemindZone(String remindZone) { this.remindZone = remindZone; }
}
