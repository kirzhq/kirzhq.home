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
        jdbc.execute("create table if not exists home_note_folders (id bigserial primary key, name varchar(120) not null unique, created_at timestamptz not null default now())");
        jdbc.execute("alter table home_notes add column if not exists folder_id bigint references home_note_folders(id) on delete set null");
        jdbc.execute("create table if not exists home_note_revisions (id bigserial primary key, note_id bigint not null references home_notes(id) on delete cascade, text varchar(10000) not null, created_at timestamptz not null default now())");
        jdbc.execute("create index if not exists idx_home_note_revisions_note on home_note_revisions(note_id, created_at desc)");
    }

    public List<Note> findAll() {
        return jdbc.query("""
                select id, text, created_at, folder_id
                from home_notes
                order by created_at desc, id desc
                """, NoteRepository::map);
    }

    public Note create(String text, Long folderId) {
        return jdbc.queryForObject("""
                insert into home_notes (text, folder_id)
                values (?, ?)
                returning id, text, created_at, folder_id
                """, NoteRepository::map, text, folderId);
    }

    public Note update(long id, String text, Long folderId) {
        jdbc.update("insert into home_note_revisions(note_id, text) select id, text from home_notes n where id = ? and text <> ? and not exists (select 1 from home_note_revisions r where r.note_id = n.id and r.created_at > now() - interval '5 minutes')", id, text);
        return jdbc.query("""
                update home_notes set text = ?, folder_id = ? where id = ?
                returning id, text, created_at, folder_id
                """, NoteRepository::map, text, folderId, id).stream().findFirst().orElse(null);
    }

    public List<Folder> folders() { return jdbc.query("select id, name from home_note_folders order by lower(name)", (result, row) -> new Folder(result.getLong("id"), result.getString("name"))); }
    public Folder createFolder(String name) { return jdbc.queryForObject("insert into home_note_folders(name) values (?) returning id, name", (result, row) -> new Folder(result.getLong("id"), result.getString("name")), name); }
    public Folder renameFolder(long id, String name) { return jdbc.query("update home_note_folders set name = ? where id = ? returning id, name", (result, row) -> new Folder(result.getLong("id"), result.getString("name")), name, id).stream().findFirst().orElse(null); }
    public boolean deleteFolder(long id) { return jdbc.update("delete from home_note_folders where id = ?", id) > 0; }

    public boolean delete(long id) {
        return jdbc.update("delete from home_notes where id = ?", id) > 0;
    }

    public List<Revision> revisions(long noteId) { return jdbc.query("select id, note_id, text, created_at from home_note_revisions where note_id = ? order by created_at desc limit 50", (result, row) -> new Revision(result.getLong("id"), result.getLong("note_id"), result.getString("text"), result.getObject("created_at", OffsetDateTime.class)), noteId); }

    private static Note map(ResultSet result, int row) throws SQLException {
        return new Note(
                result.getLong("id"),
                result.getString("text"),
                result.getObject("created_at", OffsetDateTime.class),
                result.getObject("folder_id", Long.class));
    }

    public record Note(long id, String text, OffsetDateTime createdAt, Long folderId) {
    }
    public record Folder(long id, String name) {}
    public record Revision(long id, long noteId, String text, OffsetDateTime createdAt) {}
}
