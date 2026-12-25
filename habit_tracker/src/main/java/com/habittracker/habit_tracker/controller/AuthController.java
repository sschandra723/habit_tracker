package com.habittracker.habit_tracker.controller;

import com.habittracker.habit_tracker.dto.EmailRequest;
import com.habittracker.habit_tracker.dto.LoginRequest;
import com.habittracker.habit_tracker.dto.PasswordResetRequest;
import com.habittracker.habit_tracker.dto.RefreshRequest;
import com.habittracker.habit_tracker.dto.SignupRequest;
import com.habittracker.habit_tracker.service.AuthService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

/** Whatever signs someone in answers with { "accessToken": "...", "refreshToken": "..." }. */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @PostMapping("/signup")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, String> signup(@Valid @RequestBody SignupRequest request) {
        return authService.signup(request);
    }

    @PostMapping("/login")
    public Map<String, String> login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    /** What this server is set up for, so the app doesn't offer what won't work. */
    @GetMapping("/options")
    public Map<String, Boolean> options() {
        return Map.of("passwordReset", authService.canSendMail());
    }

    /** Body: { "email": "..." }. Always answers the same, whether or not there's an account. */
    @PostMapping("/forgot")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void forgot(@Valid @RequestBody EmailRequest request) {
        authService.sendResetLink(request.email());
    }

    /** Body: { "token": "from the link", "password": "the new one" } */
    @PostMapping("/reset")
    public Map<String, String> reset(@Valid @RequestBody PasswordResetRequest request) {
        return authService.resetPassword(request);
    }

    @PostMapping("/refresh")
    public Map<String, String> refresh(@Valid @RequestBody RefreshRequest request) {
        return authService.refresh(request.refreshToken());
    }
}
