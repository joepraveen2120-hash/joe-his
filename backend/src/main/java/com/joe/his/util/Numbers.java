package com.joe.his.util;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

/** Document numbers built from the row id, so two users saving together can never get the same one. */
public final class Numbers {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyyyMMdd");

    private Numbers() {}

    public static String of(String prefix, Long id) {
        return String.format("%s-%s-%05d", prefix, HisClock.today().format(DAY), id);
    }

    /** Placeholder used between the first insert (which creates the id) and the real number. */
    public static String temporary() {
        return "T" + UUID.randomUUID().toString().replace("-", "").substring(0, 18);
    }
}
