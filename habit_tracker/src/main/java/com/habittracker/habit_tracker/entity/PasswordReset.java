package com.habittracker.habit_tracker.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;

import java.time.Instant;

/** A link someone was sent to choose a new password. Only a fingerprint of it is kept, so the database can't be used to open accounts. */
@Entity
@Table(name = "password_resets")
@Getter
public class PasswordReset {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    @Column(nullable = false, unique = true, length = 64)
    private String fingerprint;

    @Column(nullable = false)
    private Instant createdAt;

    protected PasswordReset() {} // for JPA

    public PasswordReset(User user, String fingerprint, Instant createdAt) {
        this.user = user;
        this.fingerprint = fingerprint;
        this.createdAt = createdAt;
    }
}
