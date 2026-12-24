package com.habittracker.habit_tracker.service;

import com.habittracker.habit_tracker.dto.UserDTO;
import com.habittracker.habit_tracker.entity.User;
import com.habittracker.habit_tracker.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class UserService {

    private final UserRepository users;

    public UserService(UserRepository users) {
        this.users = users;
    }

    @Transactional(readOnly = true)
    public UserDTO getUserByEmail(String email) {
        return toDto(requireUser(email));
    }

    @Transactional
    public UserDTO updateName(String email, String newName) {
        User user = requireUser(email);
        user.setName(newName.trim());
        return toDto(users.save(user));
    }

    /** The signed-in user. Their token can outlive the account, in which case they are signed out. */
    public User requireUser(String email) {
        return users.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "You've been signed out. Sign in again to continue."));
    }

    private static UserDTO toDto(User user) {
        return new UserDTO(user.getId(), user.getName(), user.getEmail());
    }
}
