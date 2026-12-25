package com.habittracker.habit_tracker.controller;

import com.habittracker.habit_tracker.dto.GoalDTO;
import com.habittracker.habit_tracker.dto.HabitDTO;
import com.habittracker.habit_tracker.service.HabitService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/habits")
public class HabitController {

    private final HabitService habitService;

    public HabitController(HabitService habitService) {
        this.habitService = habitService;
    }

    @GetMapping
    public List<HabitDTO> getMyHabits(Authentication auth) {
        return habitService.getHabitsForUser(auth.getName());
    }

    @PostMapping
    public HabitDTO createHabit(@Valid @RequestBody HabitDTO dto, Authentication auth) {
        return habitService.createHabit(dto, auth.getName());
    }

    @PutMapping("/{id}")
    public HabitDTO updateHabit(@PathVariable Long id, @Valid @RequestBody HabitDTO dto, Authentication auth) {
        return habitService.updateHabit(id, dto, auth.getName());
    }

    /** Body: { "constellation": "Orion", "startedOn": "2026-12-25" } */
    @PatchMapping("/{id}/constellation")
    public HabitDTO setConstellation(@PathVariable Long id, @Valid @RequestBody GoalDTO goal, Authentication auth) {
        return habitService.setConstellation(id, goal, auth.getName());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteHabit(@PathVariable Long id, Authentication auth) {
        habitService.deleteHabit(id, auth.getName());
    }
}
