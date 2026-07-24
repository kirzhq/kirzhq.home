package com.kirzhq.home;

import java.net.URI;
import java.util.Map;
import java.util.UUID;

import tools.jackson.databind.JsonNode;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/calendar")
public class CalendarController {
    private static final String STATE_KEY = "google-calendar-oauth-state";
    private final GoogleCalendarService calendar;
    public CalendarController(GoogleCalendarService calendar) { this.calendar = calendar; }

    @GetMapping("/status")
    Map<String, Boolean> status() {
        return Map.of("configured", calendar.configured(), "connected", calendar.connected());
    }
    @GetMapping("/google/connect")
    ResponseEntity<Void> connect(HttpSession session) {
        String state = UUID.randomUUID().toString();
        session.setAttribute(STATE_KEY, state);
        return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(calendar.authorizationUrl(state))).build();
    }
    @GetMapping("/google/callback")
    ResponseEntity<Void> callback(@RequestParam(required = false) String code,
            @RequestParam(required = false) String state, @RequestParam(required = false) String error,
            HttpSession session) {
        String expected = (String) session.getAttribute(STATE_KEY);
        session.removeAttribute(STATE_KEY);
        if (error != null) return redirect("/calendar?google=cancelled");
        if (code == null || state == null || expected == null || !expected.equals(state))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректное состояние OAuth");
        calendar.exchangeCode(code);
        return redirect("/calendar?google=connected");
    }
    @PostMapping("/google/disconnect")
    Map<String, Boolean> disconnect() { calendar.disconnect(); return Map.of("connected", false); }
    @GetMapping("/events")
    JsonNode events(@RequestParam String timeMin, @RequestParam String timeMax) {
        return calendar.listEvents(timeMin, timeMax);
    }
    @PostMapping("/events")
    @ResponseStatus(HttpStatus.CREATED)
    JsonNode create(@RequestBody JsonNode event) { return calendar.createEvent(event); }
    @PutMapping("/events/{eventId}")
    JsonNode update(@PathVariable String eventId, @RequestBody JsonNode event) {
        return calendar.updateEvent(eventId, event);
    }
    @DeleteMapping("/events/{eventId}")
    ResponseEntity<Void> delete(@PathVariable String eventId) {
        calendar.deleteEvent(eventId);
        return ResponseEntity.noContent().build();
    }
    private static ResponseEntity<Void> redirect(String location) {
        return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(location)).build();
    }
}
