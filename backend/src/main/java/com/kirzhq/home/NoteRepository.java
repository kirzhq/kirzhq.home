package com.kirzhq.home;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;

import org.springframework.jdbc.core.JdbcOperations;
import org.springframework.stereotype.Repository;

import jakarta.annotation.PostConstruct;

@Repository
public class NoteRepository {
    private final JdbcOperations jdbc;

    public NoteRepository(JdbcOperations jdbc) {
        this.jdbc = jdbc;
    }

    @PostConstruct
    void initialize() {
        jdbc.execute("""
                create table if not exists home_notes (
                    id bigserial primary key,
                    text varchar(10000) not null,
                    created_at timestamptz not null default now()
                )
                """);
    }

    public List<Note> findAll() {
        return jdbc.query("""
                select id, text, created_at
                from home_notes
                order by created_at desc, id desc
                """, NoteRepository::map);
    }

    public Note create(String text) {
        return jdbc.queryForObject("""
                insert into home_notes (text)
                values (?)
                returning id, text, created_at
                """, NoteRepository::map, text);
    }

    public Note update(long id, String text) {
        return jdbc.query("""
                update home_notes set text = ? where id = ?
                returning id, text, created_at
                """, NoteRepository::map, text, id).stream().findFirst().orElse(null);
    }

    public boolean delete(long id) {
        return jdbc.update("delete from home_notes where id = ?", id) > 0;
    }

    private static Note map(ResultSet result, int row) throws SQLException {
        return new Note(
                result.getLong("id"),
                result.getString("text"),
                result.getObject("created_at", OffsetDateTime.class));
    }

    public record Note(long id, String text, OffsetDateTime createdAt) {
    }
}
