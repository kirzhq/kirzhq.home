package com.kirzhq.home;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Map;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcOperations;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class GoogleCalendarService {
    private static final String SCOPE = "https://www.googleapis.com/auth/calendar";
    private static final String TOKEN_URL = "https://oauth2.googleapis.com/token";
    private static final String EVENTS_URL = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
    private final JdbcOperations jdbc;
    private final ObjectMapper json;
    private final HttpClient http = HttpClient.newHttpClient();
    // события за период живут минуту: главная и календарь не ходят в Google на каждое открытие
    private static final java.time.Duration EVENTS_TTL = java.time.Duration.ofSeconds(60);
    private final java.util.Map<String, CachedEvents> eventsCache = new java.util.concurrent.ConcurrentHashMap<>();
    private final String clientId;
    private final String clientSecret;
    private final String redirectUri;

    public GoogleCalendarService(JdbcOperations jdbc, ObjectMapper json,
            @Value("${app.google.client-id:}") String clientId,
            @Value("${app.google.client-secret:}") String clientSecret,
            @Value("${app.google.redirect-uri:https://home.kirzhq.ru/api/calendar/google/callback}") String redirectUri) {
        this.jdbc = jdbc;
        this.json = json;
        this.clientId = clientId;
        this.clientSecret = clientSecret;
        this.redirectUri = redirectUri;
    }

    @PostConstruct
    void initialize() {
        jdbc.execute("""
                create table if not exists home_google_calendar_token (
                    id smallint primary key default 1 check (id = 1),
                    access_token text not null,
                    refresh_token text,
                    expires_at timestamptz not null,
                    updated_at timestamptz not null default now()
                )
                """);
    }

    boolean configured() { return !clientId.isBlank() && !clientSecret.isBlank(); }

    boolean connected() {
        return configured() && !jdbc.query("select id from home_google_calendar_token where id = 1",
                (result, row) -> result.getInt(1)).isEmpty();
    }

    String authorizationUrl(String state) {
        requireConfigured();
        return "https://accounts.google.com/o/oauth2/v2/auth"
                + "?client_id=" + encode(clientId)
                + "&redirect_uri=" + encode(redirectUri)
                + "&response_type=code&scope=" + encode(SCOPE)
                + "&access_type=offline&include_granted_scopes=true&prompt=consent"
                + "&state=" + encode(state);
    }

    void exchangeCode(String code) {
        eventsCache.clear();
        JsonNode response = tokenRequest(Map.of(
                "code", code, "client_id", clientId, "client_secret", clientSecret,
                "redirect_uri", redirectUri, "grant_type", "authorization_code"));
        saveToken(requiredText(response, "access_token"), response.path("refresh_token").asText(null),
                response.path("expires_in").asLong(3600));
    }

    JsonNode listEvents(String timeMin, String timeMax) {
        String key = timeMin + "|" + timeMax;
        CachedEvents cached = eventsCache.get(key);
        if (cached != null && cached.expiresAt().isAfter(Instant.now())) return cached.events();
        JsonNode events = googleRequest("GET", EVENTS_URL + "?singleEvents=true&orderBy=startTime&maxResults=2500"
                + "&timeMin=" + encode(timeMin) + "&timeMax=" + encode(timeMax), null);
        if (eventsCache.size() > 200) eventsCache.clear();
        eventsCache.put(key, new CachedEvents(events, Instant.now().plus(EVENTS_TTL)));
        return events;
    }
    JsonNode createEvent(JsonNode event) { eventsCache.clear(); return googleRequest("POST", EVENTS_URL, event); }
    JsonNode updateEvent(String id, JsonNode event) { eventsCache.clear(); return googleRequest("PUT", EVENTS_URL + "/" + encode(id), event); }
    void deleteEvent(String id) { eventsCache.clear(); googleRequest("DELETE", EVENTS_URL + "/" + encode(id), null); }
    void disconnect() { eventsCache.clear(); jdbc.update("delete from home_google_calendar_token where id = 1"); }

    private JsonNode googleRequest(String method, String url, JsonNode body) {
        try {
            HttpRequest.Builder request = HttpRequest.newBuilder(URI.create(url))
                    .header("Authorization", "Bearer " + validAccessToken()).header("Accept", "application/json");
            if (body != null) request.header("Content-Type", "application/json");
            request.method(method, body == null ? HttpRequest.BodyPublishers.noBody()
                    : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
            HttpResponse<String> response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 204) return json.createObjectNode();
            if (response.statusCode() < 200 || response.statusCode() >= 300)
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google Calendar вернул ошибку");
            return json.readTree(response.body());
        } catch (ResponseStatusException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Не удалось связаться с Google Calendar");
        }
    }

    private String validAccessToken() {
        Token token = jdbc.query("select access_token, refresh_token, expires_at from home_google_calendar_token where id = 1",
                GoogleCalendarService::mapToken).stream().findFirst()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT, "Google Calendar не подключён"));
        if (token.expiresAt().isAfter(Instant.now().plusSeconds(30))) return token.accessToken();
        if (token.refreshToken() == null || token.refreshToken().isBlank())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Подключите Google Calendar заново");
        JsonNode response = tokenRequest(Map.of("client_id", clientId, "client_secret", clientSecret,
                "refresh_token", token.refreshToken(), "grant_type", "refresh_token"));
        String accessToken = requiredText(response, "access_token");
        jdbc.update("update home_google_calendar_token set access_token = ?, expires_at = ?, updated_at = now() where id = 1",
                accessToken, Timestamp.from(Instant.now().plusSeconds(response.path("expires_in").asLong(3600) - 30)));
        return accessToken;
    }

    private JsonNode tokenRequest(Map<String, String> fields) {
        requireConfigured();
        String body = fields.entrySet().stream().map(e -> encode(e.getKey()) + "=" + encode(e.getValue()))
                .reduce((a, b) -> a + "&" + b).orElse("");
        try {
            HttpResponse<String> response = http.send(HttpRequest.newBuilder(URI.create(TOKEN_URL))
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                JsonNode error = json.readTree(response.body());
                if (fields.containsKey("refresh_token") && "invalid_grant".equals(error.path("error").asText())) {
                    disconnect();
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Подключите Google Calendar заново");
                }
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Google не принял OAuth-запрос");
            }
            return json.readTree(response.body());
        } catch (ResponseStatusException exception) {
            throw exception;
        } catch (Exception exception) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Не удалось выполнить OAuth-запрос Google");
        }
    }

    private void saveToken(String access, String refresh, long expiresIn) {
        jdbc.update("""
                insert into home_google_calendar_token (id, access_token, refresh_token, expires_at, updated_at)
                values (1, ?, ?, ?, now()) on conflict (id) do update set access_token = excluded.access_token,
                refresh_token = coalesce(excluded.refresh_token, home_google_calendar_token.refresh_token),
                expires_at = excluded.expires_at, updated_at = now()
                """, access, refresh, Timestamp.from(Instant.now().plusSeconds(expiresIn - 30)));
    }
    private void requireConfigured() {
        if (!configured()) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Добавьте GOOGLE_CLIENT_ID и GOOGLE_CLIENT_SECRET на сервере");
    }
    private static String requiredText(JsonNode node, String name) {
        String value = node.path(name).asText("");
        if (value.isBlank()) throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Некорректный ответ Google");
        return value;
    }
    private static Token mapToken(ResultSet result, int row) throws SQLException {
        return new Token(result.getString("access_token"), result.getString("refresh_token"),
                result.getObject("expires_at", java.time.OffsetDateTime.class).toInstant());
    }
    private static String encode(String value) { return URLEncoder.encode(value, StandardCharsets.UTF_8); }
    private record Token(String accessToken, String refreshToken, Instant expiresAt) {}

    private record CachedEvents(JsonNode events, Instant expiresAt) {}
}
