package com.joe.his.util;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonMappingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Copies a request body onto an entity.
 * Only plain values are copied: ids, audit fields and linked records are never taken from the client,
 * and callers name the workflow fields (status, approved amounts…) that only the server may set.
 */
@Component
@RequiredArgsConstructor
public class BodyMapper {

    private static final Set<String> PROTECTED =
            Set.of("id", "createdBy", "createdDate", "modifiedBy", "modifiedDate", "active");

    private final ObjectMapper objectMapper;

    public <T> T apply(T target, Map<String, Object> body, String... serverOnly) {
        Set<String> blocked = Set.of(serverOnly);
        Map<String, Object> values = new LinkedHashMap<>();
        body.forEach((k, v) -> {
            if (PROTECTED.contains(k) || blocked.contains(k) || v instanceof Map || v instanceof List) return;
            values.put(k, v instanceof String s && s.isBlank() ? null : v);
        });
        try {
            return objectMapper.updateValue(target, values);
        } catch (JsonMappingException e) {
            String field = e.getPath().isEmpty() ? "a field" : e.getPath().get(e.getPath().size() - 1).getFieldName();
            throw ApiException.badRequest("Invalid value for " + field);
        }
    }

    public String toJson(Object value) {
        try { return objectMapper.writeValueAsString(value); }
        catch (JsonProcessingException e) { throw new IllegalStateException(e); }
    }

    // ── Reading single values ─────────────────────────────────────────────────

    public static String str(Map<String, Object> b, String k) {
        Object v = b.get(k);
        return v == null || v.toString().isBlank() ? null : v.toString().trim();
    }

    public static String required(Map<String, Object> b, String k, String label) {
        String v = str(b, k);
        if (v == null) throw ApiException.badRequest(label + " is required");
        return v;
    }

    public static Long id(Map<String, Object> b, String k) {
        String v = str(b, k);
        if (v == null) return null;
        try { return Long.valueOf(v); }
        catch (NumberFormatException e) { throw ApiException.badRequest("Invalid value for " + k); }
    }

    public static BigDecimal money(Map<String, Object> b, String k) {
        String v = str(b, k);
        if (v == null) return null;
        try { return Money.of(new BigDecimal(v)); }
        catch (NumberFormatException e) { throw ApiException.badRequest("Invalid amount"); }
    }

    public static boolean bool(Map<String, Object> b, String k) {
        return Boolean.parseBoolean(String.valueOf(b.get(k)));
    }
}
