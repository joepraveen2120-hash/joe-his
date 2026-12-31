package com.joe.his.service.reports;

import com.joe.his.util.ApiException;
import com.joe.his.util.HisClock;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Function;
import java.util.function.ToLongFunction;

/** The period of a report. It never reaches into the future. */
record Span(LocalDate from, LocalDate to) {

    private static final int LONGEST = 731, BY_DAY = 45, BY_WEEK = 200;

    static Span of(LocalDate from, LocalDate to) {
        LocalDate today = HisClock.today(), end = to.isAfter(today) ? today : to;
        if (from.isAfter(end)) throw ApiException.badRequest(from.isAfter(today) ? "This period has not begun yet" : "The first day must lie before the last one");
        if (ChronoUnit.DAYS.between(from, end) >= LONGEST) throw ApiException.badRequest("Choose a period of up to two years");
        return new Span(from, end);
    }

    long days() { return ChronoUnit.DAYS.between(from, to) + 1; }

    LocalDateTime start() { return from.atStartOfDay(); }

    /** The first moment after the period. */
    LocalDateTime end() { return to.plusDays(1).atStartOfDay(); }

    /** The period of the same length just before. */
    Span before() { return new Span(from.minusDays(days()), from.minusDays(1)); }

    boolean has(LocalDateTime t) { return t != null && !t.isBefore(start()) && t.isBefore(end()); }

    boolean has(LocalDate d) { return d != null && !d.isBefore(from) && !d.isAfter(to); }

    /** Up to 45 days each day has its own column, then each week, then each month. */
    Report.Type step() { return days() <= BY_DAY ? Report.Type.DAY : days() <= BY_WEEK ? Report.Type.WEEK : Report.Type.MONTH; }

    private LocalDate first(LocalDate day) {
        LocalDate first = switch (step()) { case WEEK -> day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)); case MONTH -> day.withDayOfMonth(1); default -> day; };
        return first.isBefore(from) ? from : first;
    }

    /** The first day of every column. */
    List<LocalDate> steps() { return from.datesUntil(to.plusDays(1)).map(this::first).distinct().toList(); }

    /** One row for each day, week or month: how many of each list fall into it. */
    @SafeVarargs
    final List<List<Object>> along(List<LocalDate>... lists) {
        List<List<Object>> rows = new ArrayList<>();
        for (LocalDate step : steps()) {
            List<Object> row = new ArrayList<>(List.of(step));
            for (List<LocalDate> list : lists) row.add(list.stream().filter(this::has).filter(d -> first(d).equals(step)).count());
            rows.add(row);
        }
        return rows;
    }

    /** One row for each day, week or month with the sum of a value. */
    <T> List<List<Object>> sums(List<T> list, Function<T, LocalDate> day, ToLongFunction<T> value) {
        return steps().stream().map(step -> Report.row(step, list.stream().filter(x -> has(day.apply(x)) && first(day.apply(x)).equals(step)).mapToLong(value).sum())).toList();
    }

    /** One row for each day, week or month with the average of a value of each day. */
    List<List<Object>> averages(ToLongFunction<LocalDate> value) {
        return steps().stream().map(step -> {
            List<LocalDate> days = from.datesUntil(to.plusDays(1)).filter(d -> first(d).equals(step)).toList();
            return Report.row(step, Math.round(days.stream().mapToLong(value).average().orElse(0)));
        }).toList();
    }
}
