package com.habittracker.habit_tracker.service;

import com.habittracker.habit_tracker.dto.LoginRequest;
import com.habittracker.habit_tracker.dto.SignupRequest;
import com.habittracker.habit_tracker.entity.User;
import com.habittracker.habit_tracker.repository.UserRepository;
import com.habittracker.habit_tracker.util.JwtUtil;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
public class AuthService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    public AuthService(UserRepository users, PasswordEncoder passwordEncoder, JwtUtil jwtUtil) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
    }

    /** Create an account and sign straight in to it. */
    @Transactional
    public Map<String, String> signup(SignupRequest request) {
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        if (users.existsByEmailIgnoreCase(email)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "That email already has an account. Sign in instead.");
        }

        User user = new User();
        user.setName(request.name().trim());
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(request.password()));
        users.save(user);
        return tokensFor(user);
    }

    /** A wrong password and an unknown email get the same answer, so this can't be used to find out who has an account. */
    @Transactional(readOnly = true)
    public Map<String, String> login(LoginRequest request) {
        return findByTypedEmail(request.email())
                .filter(user -> passwordEncoder.matches(request.password(), user.getPassword()))
                .map(this::tokensFor)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "That email and password don't match an account."));
    }

    /** Swap a refresh token for a new pair, so anyone who opens the app at least once a week stays signed in. */
    @Transactional(readOnly = true)
    public Map<String, String> refresh(String refreshToken) {
        return jwtUtil.emailFromRefreshToken(refreshToken)
                .flatMap(users::findByEmail)
                .map(this::tokensFor)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "You've been signed out. Sign in again to continue."));
    }

    /** Older accounts may have capitals in their stored email, so try it exactly as typed first. */
    private Optional<User> findByTypedEmail(String typed) {
        String email = typed.trim();
        return users.findByEmail(email).or(() -> users.findFirstByEmailIgnoreCase(email));
    }

    private Map<String, String> tokensFor(User user) {
        return Map.of(
                "accessToken", jwtUtil.generateToken(user.getEmail()),
                "refreshToken", jwtUtil.generateRefreshToken(user.getEmail()));
    }
}
