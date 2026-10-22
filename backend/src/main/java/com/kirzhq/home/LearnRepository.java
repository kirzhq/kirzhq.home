package com.kirzhq.home;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.jdbc.core.JdbcOperations;
import org.springframework.stereotype.Repository;

import jakarta.annotation.PostConstruct;

@Repository
public class LearnRepository {
    private final JdbcOperations jdbc;

    public LearnRepository(JdbcOperations jdbc) {
        this.jdbc = jdbc;
    }

    @PostConstruct
    void initialize() {
        jdbc.execute("""
                create table if not exists home_learn_progress (
                    topic_id varchar(16) primary key,
                    status varchar(8) not null check (status in ('seen', 'hint', 'self')),
                    updated_at timestamptz not null default now()
                )
                """);
        jdbc.execute("""
                create table if not exists home_learn_state (
                    id smallint primary key default 1 check (id = 1),
                    current_topic varchar(16),
                    updated_at timestamptz not null default now()
                )
                """);
    }

    public Map<String, String> progress() {
        Map<String, String> result = new LinkedHashMap<>();
        jdbc.query("select topic_id, status from home_learn_progress order by topic_id",
                (row) -> { result.put(row.getString("topic_id"), row.getString("status")); });
        return result;
    }

    public void setStatus(String topicId, String status) {
        if (status.equals("none")) {
            jdbc.update("delete from home_learn_progress where topic_id = ?", topicId);
            return;
        }
        jdbc.update("""
                insert into home_learn_progress (topic_id, status) values (?, ?)
                on conflict (topic_id) do update set status = excluded.status, updated_at = now()
                """, topicId, status);
    }

    public String currentTopic() {
        return jdbc.query("select current_topic from home_learn_state where id = 1",
                (result, row) -> result.getString("current_topic")).stream().findFirst().orElse(null);
    }

    public void setCurrentTopic(String topicId) {
        jdbc.update("""
                insert into home_learn_state (id, current_topic) values (1, ?)
                on conflict (id) do update set current_topic = excluded.current_topic, updated_at = now()
                """, topicId);
    }
}
