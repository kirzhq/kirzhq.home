package com.kirzhq.home;

import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/learn")
public class LearnController {
    private static final Pattern TOPIC_ID = Pattern.compile("[a-z][0-9]{1,3}");
    private static final Set<String> STATUSES = Set.of("none", "seen", "hint", "self");

    private final LearnRepository learn;

    public LearnController(LearnRepository learn) {
        this.learn = learn;
    }

    @GetMapping
    LearnState state() {
        return new LearnState(learn.progress(), learn.currentTopic());
    }

    @PutMapping("/progress/{topicId}")
    Map<String, String> setStatus(@PathVariable String topicId, @RequestBody StatusRequest request) {
        String status = request.status() == null ? "" : request.status();
        if (!STATUSES.contains(status)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Неизвестный статус");
        learn.setStatus(topicId(topicId), status);
        return Map.of("topic", topicId, "status", status);
    }

    @PutMapping("/current")
    Map<String, String> setCurrent(@RequestBody CurrentRequest request) {
        learn.setCurrentTopic(topicId(request.topic()));
        return Map.of("topic", request.topic());
    }

    private String topicId(String source) {
        if (source == null || !TOPIC_ID.matcher(source).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Некорректная тема");
        }
        return source;
    }

    record LearnState(Map<String, String> progress, String current) {}
    record StatusRequest(String status) {}
    record CurrentRequest(String topic) {}
}
