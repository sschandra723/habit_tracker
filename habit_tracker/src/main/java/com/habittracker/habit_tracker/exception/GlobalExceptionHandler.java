package com.habittracker.habit_tracker.exception;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.ErrorResponse;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Every error leaves the API in the same shape: { "message": "...", "status": 400 }.
 * The frontend shows the message as it is, so each one is written for the person reading it.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** Problems raised on purpose: not found, already registered, wrong password. */
    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, Object>> handleStatus(ResponseStatusException ex) {
        String message = ex.getReason() != null ? ex.getReason() : "That didn't work. Try again.";
        return ResponseEntity.status(ex.getStatusCode()).body(body(ex.getStatusCode(), message));
    }

    /** A field broke one of its rules. "fields" lists each one, so forms can point at it. */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(MethodArgumentNotValidException ex) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (FieldError error : ex.getBindingResult().getFieldErrors()) {
            fields.putIfAbsent(error.getField(), error.getDefaultMessage());
        }
        String first = fields.values().stream().findFirst().orElse("Check what you entered and try again.");
        Map<String, Object> body = body(HttpStatus.BAD_REQUEST, first);
        body.put("fields", fields);
        return ResponseEntity.badRequest().body(body);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    public ResponseEntity<Map<String, Object>> handleUnreadable(Exception ex) {
        return ResponseEntity.badRequest().body(body(HttpStatus.BAD_REQUEST, "The server couldn't read that request."));
    }

    /** Two requests tried to save the same thing at once and the database kept the first. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, Object>> handleConflict(DataIntegrityViolationException ex) {
        log.warn("Conflicting write", ex);
        return ResponseEntity.status(HttpStatus.CONFLICT).body(body(HttpStatus.CONFLICT, "That was already saved."));
    }

    /** Anything unexpected is logged in full and described only in general terms. */
    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> handleAnythingElse(Exception ex) {
        if (ex instanceof ErrorResponse known) { // Spring's own 404s, 405s and 415s
            return ResponseEntity.status(known.getStatusCode())
                    .body(body(known.getStatusCode(), "The server doesn't recognise that request."));
        }
        log.error("Unexpected error", ex);
        return ResponseEntity.internalServerError()
                .body(body(HttpStatus.INTERNAL_SERVER_ERROR, "Something went wrong on the server. Try again in a moment."));
    }

    private static Map<String, Object> body(HttpStatusCode status, String message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("message", message);
        body.put("status", status.value());
        return body;
    }
}
