package com.joe.his.util;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/** Dates as they are written in messages and log entries. */
public final class Dates {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    private Dates() {}

    /** 28 Dec 2026 */
    public static String day(LocalDate date) { return date == null ? "" : date.format(DAY); }
}
