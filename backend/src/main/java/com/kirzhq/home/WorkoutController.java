package com.kirzhq.home;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcOperations;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import jakarta.annotation.PostConstruct;

// Дневник тренировок: одна запись на день, подходы хранятся как JSON (Postgres сам проверяет, что это валидный JSON)
@RestController
@RequestMapping("/api/workouts")
public class WorkoutController {
    private static final int MAX_BODY = 20_000;

    private final JdbcOperations jdbc;

    public WorkoutController(JdbcOperations jdbc) {
        this.jdbc = jdbc;
    }

    @PostConstruct
    void initialize() {
        jdbc.execute("""
                create table if not exists home_workouts (
                    workout_date date primary key,
                    plan char(1) not null check (plan in ('A', 'B')),
                    data jsonb not null,
                    updated_at timestamptz not null default now()
                )
                """);
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    String list() {
        return jdbc.queryForObject("""
                select coalesce(json_agg(json_build_object('date', workout_date, 'plan', plan, 'data', data)
                                         order by workout_date desc), '[]')::text
                from (select * from home_workouts order by workout_date desc limit 400) recent
                """, String.class);
    }

    @PutMapping(path = "/{date}", consumes = MediaType.APPLICATION_JSON_VALUE)
    Map<String, String> save(@PathVariable String date, @RequestParam String plan, @RequestBody String data) {
        if (!plan.equals("A") && !plan.equals("B")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Неизвестная тренировка");
        if (data.length() > MAX_BODY) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Слишком большая запись");
        LocalDate day = day(date);
        try {
            jdbc.update("""
                    insert into home_workouts (workout_date, plan, data) values (?, ?, ?::jsonb)
                    on conflict (workout_date) do update set plan = excluded.plan, data = excluded.data, updated_at = now()
                    """, day, plan, data);
        } catch (org.springframework.dao.DataAccessException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректные данные");
        }
        return Map.of("date", day.toString(), "plan", plan);
    }

    @DeleteMapping("/{date}")
    Map<String, String> delete(@PathVariable String date) {
        LocalDate day = day(date);
        jdbc.update("delete from home_workouts where workout_date = ?", day);
        return Map.of("date", day.toString());
    }

    private LocalDate day(String source) {
        try {
            return LocalDate.parse(source);
        } catch (DateTimeParseException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректная дата");
        }
    }
}
