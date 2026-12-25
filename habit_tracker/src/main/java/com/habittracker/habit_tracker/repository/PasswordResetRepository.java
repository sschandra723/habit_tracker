package com.habittracker.habit_tracker.repository;

import com.habittracker.habit_tracker.entity.PasswordReset;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface PasswordResetRepository extends JpaRepository<PasswordReset, Long> {

    Optional<PasswordReset> findByFingerprint(String fingerprint);

    long countByUser_IdAndCreatedAtAfter(Long userId, Instant time);

    long countByCreatedAtAfter(Instant time);

    @Modifying
    @Query("delete from PasswordReset reset where reset.user.id = :userId or reset.createdAt < :outdated")
    void deleteForUserAndOlderThan(@Param("userId") Long userId, @Param("outdated") Instant outdated);
}
