package com.habittracker.habit_tracker.util;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.Key;
import java.time.Duration;
import java.util.Date;
import java.util.Optional;

/**
 * Two kinds of token: a short-lived access token that opens the API, and a refresh token
 * that can only be exchanged for a new pair. Each is refused where the other belongs.
 */
@Component
public class JwtUtil {

    private static final Duration ACCESS_LIFETIME = Duration.ofMinutes(15);
    private static final Duration REFRESH_LIFETIME = Duration.ofDays(7);

    private static final String ACCESS = "access";
    private static final String REFRESH = "refresh";

    private final Key signingKey;

    public JwtUtil(@Value("${jwt.secret}") String secret) {
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    public String generateToken(String email) {
        return build(email, ACCESS, ACCESS_LIFETIME);
    }

    public String generateRefreshToken(String email) {
        return build(email, REFRESH, REFRESH_LIFETIME);
    }

    /** Empty if the token is expired, tampered with, or not an access token. */
    public Optional<String> emailFromAccessToken(String token) {
        return read(token, ACCESS);
    }

    /** Empty if the token is expired, tampered with, or not a refresh token. */
    public Optional<String> emailFromRefreshToken(String token) {
        return read(token, REFRESH);
    }

    private String build(String email, String type, Duration lifetime) {
        long now = System.currentTimeMillis();
        return Jwts.builder()
                .setSubject(email)
                .claim("type", type)
                .setIssuedAt(new Date(now))
                .setExpiration(new Date(now + lifetime.toMillis()))
                .signWith(signingKey)
                .compact();
    }

    private Optional<String> read(String token, String expectedType) {
        try {
            Claims claims = Jwts.parserBuilder()
                    .setSigningKey(signingKey)
                    .build()
                    .parseClaimsJws(token)
                    .getBody();
            return expectedType.equals(claims.get("type"))
                    ? Optional.ofNullable(claims.getSubject())
                    : Optional.empty();
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
