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
import java.time.Instant;
import java.time.LocalDate;
import java.util.Date;
import java.util.Map;
import java.util.Optional;

/**
 * Three kinds of token: a short-lived access token that opens the API, a refresh token that can only
 * be exchanged for a new pair, and one that comes with a reminder and can only keep one habit on one
 * day. Each is refused where another belongs.
 */
@Component
public class JwtUtil {

    private static final Duration ACCESS_LIFETIME = Duration.ofMinutes(15);
    private static final Duration REFRESH_LIFETIME = Duration.ofDays(7);
    private static final Duration KEEP_LIFETIME = Duration.ofHours(30);

    private static final String ACCESS = "access";
    private static final String REFRESH = "refresh";
    private static final String KEEP = "keep";

    /** Who a refresh token belongs to, and since when */
    public record Session(String email, Instant since) {}

    /** What the button on a reminder may do */
    public record Keeping(String email, long habitId, LocalDate day) {}

    private final Key signingKey;

    public JwtUtil(@Value("${jwt.secret}") String secret) {
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    public String generateToken(String email) {
        return build(email, ACCESS, ACCESS_LIFETIME, Map.of());
    }

    public String generateRefreshToken(String email) {
        // "iat" only knows whole seconds
        return build(email, REFRESH, REFRESH_LIFETIME, Map.of("since", System.currentTimeMillis()));
    }

    public String generateKeepToken(String email, long habitId, LocalDate day) {
        return build(email, KEEP, KEEP_LIFETIME, Map.of("habit", habitId, "day", day.toString()));
    }

    /** Empty if the token is expired, tampered with, or not an access token. */
    public Optional<String> emailFromAccessToken(String token) {
        return read(token, ACCESS).map(Claims::getSubject);
    }

    /** Empty if the token is expired, tampered with, or not a refresh token. */
    public Optional<Session> sessionFromRefreshToken(String token) {
        return read(token, REFRESH).map(claims -> new Session(claims.getSubject(),
                claims.get("since") instanceof Number since ? Instant.ofEpochMilli(since.longValue()) : claims.getIssuedAt().toInstant()));
    }

    public Optional<Keeping> keepingFromToken(String token) {
        return read(token, KEEP).map(claims ->
                new Keeping(claims.getSubject(), ((Number) claims.get("habit")).longValue(), LocalDate.parse((String) claims.get("day"))));
    }

    private String build(String email, String type, Duration lifetime, Map<String, ?> more) {
        long now = System.currentTimeMillis();
        return Jwts.builder()
                .setSubject(email)
                .addClaims(Map.copyOf(more))
                .claim("type", type)
                .setIssuedAt(new Date(now))
                .setExpiration(new Date(now + lifetime.toMillis()))
                .signWith(signingKey)
                .compact();
    }

    private Optional<Claims> read(String token, String expectedType) {
        try {
            Claims claims = Jwts.parserBuilder()
                    .setSigningKey(signingKey)
                    .build()
                    .parseClaimsJws(token)
                    .getBody();
            return expectedType.equals(claims.get("type")) && claims.getSubject() != null ? Optional.of(claims) : Optional.empty();
        } catch (JwtException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
