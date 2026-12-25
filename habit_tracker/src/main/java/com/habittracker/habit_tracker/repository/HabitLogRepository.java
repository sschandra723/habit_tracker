package com.habittracker.habit_tracker.repository;

import com.habittracker.habit_tracker.entity.HabitLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface HabitLogRepository extends JpaRepository<HabitLog, Long> {

    List<HabitLog> findByHabit_IdOrderByDateAsc(Long habitId);

    /** Every day of all of a user's habits, in one query. */
    List<HabitLog> findByHabit_User_IdOrderByDateAsc(Long userId);

    /** One row, or none. The first version of the app could save a day twice. */
    List<HabitLog> findByHabit_IdAndDate(Long habitId, LocalDate date);

    void deleteByHabit_IdAndDate(Long habitId, LocalDate date);

    /** One statement for the lot. A derived delete would send one per day logged. */
    @Modifying
    @Query("delete from HabitLog log where log.habit.id = :habitId")
    void deleteAllForHabit(@Param("habitId") Long habitId);
}
