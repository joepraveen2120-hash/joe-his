package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Reads the short "a|b|c" rows of the demo files. An empty part counts as missing. */
record Row(String[] parts) {

    static Row of(String text) { return new Row(text.split("\\|", -1)); }

    static List<Row> list(JsonNode array) {
        List<Row> rows = new ArrayList<>();
        array.forEach(n -> rows.add(of(n.asText())));
        return rows;
    }

    String text(int i) { return i < parts.length && !parts[i].isBlank() ? parts[i].trim() : null; }

    int whole(int i) { return Integer.parseInt(text(i)); }

    Integer number(int i) { return text(i) == null ? null : Integer.valueOf(text(i)); }

    Double decimal(int i) { return text(i) == null ? null : Double.valueOf(text(i)); }

    /** A request body as the screens would send it, without the empty fields. */
    static Map<String, Object> body(Object... namesAndValues) {
        Map<String, Object> body = new LinkedHashMap<>();
        for (int i = 0; i < namesAndValues.length; i += 2)
            if (namesAndValues[i + 1] != null) body.put((String) namesAndValues[i], namesAndValues[i + 1]);
        return body;
    }
}
