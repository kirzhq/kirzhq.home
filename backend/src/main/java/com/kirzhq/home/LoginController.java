package com.kirzhq.home;

import java.security.Principal;
import java.util.Map;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class LoginController {
    @GetMapping(value = "/login", produces = MediaType.TEXT_HTML_VALUE)
    Resource login() {
        return new ClassPathResource("static/login.html");
    }

    @GetMapping("/api/auth/session")
    Map<String, Object> session(Principal principal) {
        return Map.of("authenticated", true, "username", principal.getName());
    }

    @GetMapping("/api/auth/check")
    void check() {
    }
}

