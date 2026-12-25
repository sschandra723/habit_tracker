package com.habittracker.habit_tracker;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Lets a test talk to the API the way a browser would. */
@AutoConfigureMockMvc
abstract class ApiCalls {

    static final String PASSWORD = "a-good-password";

    @Autowired private MockMvc mvc;
    private final ObjectMapper json = new ObjectMapper();

    record Reply(int status, JsonNode body) {
        String message() { return body.path("message").asText(); }
    }

    Reply send(HttpMethod method, String path, String token, String body) throws Exception {
        MockHttpServletRequestBuilder request = MockMvcRequestBuilders.request(method, path);
        if (token != null) request.header("Authorization", "Bearer " + token);
        if (body != null) request.contentType(MediaType.APPLICATION_JSON).content(body);
        MockHttpServletResponse response = mvc.perform(request).andReturn().getResponse();
        String text = response.getContentAsString();
        return new Reply(response.getStatus(), json.readTree(text.isEmpty() ? "{}" : text));
    }

    Reply logIn(String email, String password) throws Exception {
        return send(HttpMethod.POST, "/api/auth/login", null,
                """
                {"email":"%s","password":"%s"}""".formatted(email, password));
    }

    private static final AtomicInteger PEOPLE = new AtomicInteger();

    record Person(String email, String accessToken, String refreshToken) {}

    Person signUp(String name) throws Exception {
        String email = name.toLowerCase() + PEOPLE.incrementAndGet() + "@example.com";
        Reply reply = send(HttpMethod.POST, "/api/auth/signup", null,
                """
                {"name":"%s","email":"%s","password":"%s"}""".formatted(name, email, PASSWORD));
        assertEquals(201, reply.status(), reply.body().toString());
        return new Person(email, reply.body().get("accessToken").asText(), reply.body().get("refreshToken").asText());
    }

    long createHabit(Person owner, String body) throws Exception {
        Reply reply = send(HttpMethod.POST, "/api/habits", owner.accessToken(), body);
        assertEquals(200, reply.status(), reply.body().toString());
        return reply.body().get("id").asLong();
    }

    JsonNode onlyHabit(Person owner) throws Exception {
        JsonNode habits = send(HttpMethod.GET, "/api/habits", owner.accessToken(), null).body();
        assertEquals(1, habits.size());
        return habits.get(0);
    }

    JsonNode habit(Person owner, long id) throws Exception {
        for (JsonNode habit : send(HttpMethod.GET, "/api/habits", owner.accessToken(), null).body()) {
            if (habit.get("id").asLong() == id) return habit;
        }
        throw new AssertionError("Habit " + id + " is missing");
    }
}
