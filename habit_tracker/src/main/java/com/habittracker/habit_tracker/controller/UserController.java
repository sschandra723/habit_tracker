package com.habittracker.habit_tracker.controller;

import com.habittracker.habit_tracker.dto.NameRequest;
import com.habittracker.habit_tracker.dto.PasswordChange;
import com.habittracker.habit_tracker.dto.UserDTO;
import com.habittracker.habit_tracker.service.AuthService;
import com.habittracker.habit_tracker.service.UserService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;
    private final AuthService authService;

    public UserController(UserService userService, AuthService authService) {
        this.userService = userService;
        this.authService = authService;
    }

    @GetMapping("/me")
    public UserDTO getMyProfile(Authentication auth) {
        return userService.getUserByEmail(auth.getName());
    }

    /** Body: { "name": "New name" } */
    @PatchMapping("/me")
    public UserDTO updateMyProfile(@Valid @RequestBody NameRequest request, Authentication auth) {
        return userService.updateName(auth.getName(), request.name());
    }

    /** Body: { "current": "...", "password": "the new one" }. Answers with new tokens, because the old ones stop working. */
    @PostMapping("/me/password")
    public Map<String, String> changeMyPassword(@Valid @RequestBody PasswordChange change, Authentication auth) {
        return authService.changePassword(auth.getName(), change);
    }
}
