package com.habittracker.habit_tracker.repository;

import com.habittracker.habit_tracker.entity.Habit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface HabitRepository extends JpaRepository<Habit, Long> {

    List<Habit> findByUser_IdOrderById(Long userId);

    Optional<Habit> findByIdAndUser_Email(Long id, String email);

    @Query("select habit.id from Habit habit where habit.remindAt is not null order by habit.id")
    List<Long> findIdsWithReminder();

    /** @return 0 if today's reminder was already taken care of */
    @Modifying
    @Query("update Habit habit set habit.remindedOn = :today where habit.id = :id and (habit.remindedOn is null or habit.remindedOn <> :today)")
    int markReminded(@Param("id") Long id, @Param("today") LocalDate today);

    /**
     * Load a habit on behalf of a signed-in user. Every endpoint that takes a habit id goes
     * through here. Someone else's habit gives the same answer as one that doesn't exist.
     */
    default Habit requireOwned(Long id, String email) {
        return findByIdAndUser_Email(id, email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Habit not found"));
    }
}
