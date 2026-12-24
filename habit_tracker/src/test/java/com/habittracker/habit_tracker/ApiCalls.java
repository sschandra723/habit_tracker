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
}
