package com.habittracker.habit_tracker.service;

import com.habittracker.habit_tracker.dto.LoginRequest;
import com.habittracker.habit_tracker.dto.PasswordChange;
import com.habittracker.habit_tracker.dto.PasswordResetRequest;
import com.habittracker.habit_tracker.dto.SignupRequest;
import com.habittracker.habit_tracker.entity.PasswordReset;
import com.habittracker.habit_tracker.entity.User;
import com.habittracker.habit_tracker.repository.PasswordResetRepository;
import com.habittracker.habit_tracker.repository.UserRepository;
import com.habittracker.habit_tracker.util.JwtUtil;
import com.habittracker.habit_tracker.util.WebPush;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@Service
public class AuthService {

    private static final Duration LINK_LIFETIME = Duration.ofHours(1);
    private static final int LINKS_AN_HOUR = 3; // for each account
    private static final int LINKS_A_DAY = 60; // for everyone together, because free ways to send email have a limit
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;
    private final PasswordResetRepository resets;
    private final Mailer mailer;
    private final TransactionTemplate transaction;
    private final String appUrl;

    public AuthService(UserRepository users, PasswordEncoder passwordEncoder, JwtUtil jwtUtil, PasswordResetRepository resets,
                       Mailer mailer, TransactionTemplate transaction, @Value("${app.url}") String appUrl) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.jwtUtil = jwtUtil;
        this.resets = resets;
        this.mailer = mailer;
        this.transaction = transaction;
        this.appUrl = appUrl;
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
        return jwtUtil.sessionFromRefreshToken(refreshToken)
                .flatMap(session -> users.findByEmail(session.email())
                        .filter(user -> user.getTokensValidFrom() == null || !session.since().isBefore(user.getTokensValidFrom())))
                .map(this::tokensFor)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "You've been signed out. Sign in again to continue."));
    }

    // ── Changing the password ────────────────────────────────────────────────

    /** Answers with new tokens for this device. Every other one is signed out, within 15 minutes at most. */
    @Transactional
    public Map<String, String> changePassword(String email, PasswordChange change) {
        User user = users.findByEmail(email)
                .filter(found -> passwordEncoder.matches(change.current(), found.getPassword()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "That isn't your current password."));
        setPassword(user, change.password());
        return tokensFor(user);
    }

    public boolean canSendMail() {
        return mailer.isReady();
    }

    /**
     * Send a link to choose a new password. The answer is the same, and just as quick, whether or not
     * the email has an account, so this can't be used to find out who does.
     */
    public void sendResetLink(String typedEmail) {
        if (!mailer.isReady()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "The server can't send emails yet.");
        }
        Thread.ofVirtual().start(() -> transaction.execute(status -> newResetLink(typedEmail)).ifPresent(mailer::send));
    }

    private Optional<Mailer.Mail> newResetLink(String typedEmail) {
        Instant now = Instant.now();
        return findByTypedEmail(typedEmail)
                .filter(user -> resets.countByUser_IdAndCreatedAtAfter(user.getId(), now.minus(LINK_LIFETIME)) < LINKS_AN_HOUR)
                .filter(user -> resets.countByCreatedAtAfter(now.minus(Duration.ofDays(1))) < LINKS_A_DAY)
                .map(user -> {
                    byte[] secret = new byte[32];
                    RANDOM.nextBytes(secret);
                    String token = WebPush.encode(secret);
                    resets.save(new PasswordReset(user, fingerprint(token), now));
                    // After the # it stays in the browser, out of every log on the way
                    return Mailer.passwordReset(user.getEmail(), user.getName(), appUrl + "/reset#" + token);
                });
    }

    /** Use the link. It works once, for an hour, and signs every other device out. */
    @Transactional
    public Map<String, String> resetPassword(PasswordResetRequest request) {
        Instant oldest = Instant.now().minus(LINK_LIFETIME);
        User user = resets.findByFingerprint(fingerprint(request.token()))
                .filter(reset -> reset.getCreatedAt().isAfter(oldest))
                .map(PasswordReset::getUser)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "This link has been used or is more than an hour old. Ask for a new one."));
        setPassword(user, request.password());
        resets.deleteForUserAndOlderThan(user.getId(), oldest);
        return tokensFor(user);
    }

    private void setPassword(User user, String password) {
        user.setPassword(passwordEncoder.encode(password));
        user.setTokensValidFrom(Instant.now().truncatedTo(ChronoUnit.MILLIS)); // as exact as the tokens
        users.save(user);
    }

    private static String fingerprint(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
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
