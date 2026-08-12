package com.kirzhq.home;

import java.security.Principal;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import org.springframework.jdbc.core.JdbcOperations;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/security")
public class SecurityController {
    private final JdbcOperations jdbc;

    public SecurityController(JdbcOperations jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/passkeys")
    List<PasskeyResponse> passkeys(Principal principal) {
        return jdbc.query("""
                SELECT c.credential_id, c.label, c.created, c.last_used, c.authenticator_transports,
                       c.backup_eligible, c.backup_state
                FROM user_credentials c
                JOIN user_entities u ON u.id = c.user_entity_user_id
                WHERE u.name = ?
                ORDER BY c.created DESC NULLS LAST, c.credential_id
                """, (rs, row) -> new PasskeyResponse(
                        rs.getString("credential_id"), rs.getString("label"), instant(rs.getTimestamp("created")),
                        instant(rs.getTimestamp("last_used")), rs.getString("authenticator_transports"),
                        rs.getBoolean("backup_eligible"), rs.getBoolean("backup_state")), principal.getName());
    }

    @PatchMapping("/passkeys")
    @Transactional
    Map<String, Boolean> rename(@RequestBody PasskeyRequest request, Principal principal) {
        String label = request.label() == null ? "" : request.label().trim();
        if (label.length() > 80) throw new IllegalArgumentException("Название не должно быть длиннее 80 символов");
        int changed = jdbc.update("""
                UPDATE user_credentials c SET label = NULLIF(?, '')
                FROM user_entities u
                WHERE c.user_entity_user_id = u.id AND u.name = ? AND c.credential_id = ?
                """, label, principal.getName(), request.credentialId());
        if (changed == 0) throw new IllegalArgumentException("Passkey не найден");
        return Map.of("updated", true);
    }

    @DeleteMapping("/passkeys")
    @Transactional
    Map<String, Boolean> delete(@RequestBody PasskeyRequest request, Principal principal) {
        int changed = jdbc.update("""
                DELETE FROM user_credentials c USING user_entities u
                WHERE c.user_entity_user_id = u.id AND u.name = ? AND c.credential_id = ?
                """, principal.getName(), request.credentialId());
        if (changed == 0) throw new IllegalArgumentException("Passkey не найден");
        return Map.of("deleted", true);
    }

    private static Instant instant(Timestamp value) {
        return value == null ? null : value.toInstant();
    }

    record PasskeyRequest(String credentialId, String label) {}
    record PasskeyResponse(String credentialId, String label, Instant created, Instant lastUsed,
            String transports, boolean backupEligible, boolean backupState) {}
}
