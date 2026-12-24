package com.habittracker.habit_tracker.controller;

import com.habittracker.habit_tracker.dto.NameRequest;
import com.habittracker.habit_tracker.dto.UserDTO;
import com.habittracker.habit_tracker.service.UserService;
import jakarta.validation.Valid;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final UserService userService;

    public UserController(UserService userService) {
        this.userService = userService;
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
}
