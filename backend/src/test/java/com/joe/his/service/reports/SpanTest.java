package com.joe.his.service.reports;

import com.joe.his.util.ApiException;
import com.joe.his.util.HisClock;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/** The periods and the small sums of the reports. */
class SpanTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 31);

    private static Span span(String from, String to) {
        AtomicReference<Span> out = new AtomicReference<>();
        HisClock.at(TODAY.atTime(12, 0), () -> out.set(Span.of(LocalDate.parse(from), LocalDate.parse(to))));
        return out.get();
    }

    @Test
    void aPeriodEndsTodayAtTheLatest() {
        assertEquals(TODAY, span("2026-12-01", "2027-01-31").to());
        assertThrows(ApiException.class, () -> span("2027-01-01", "2027-01-31"));
        assertThrows(ApiException.class, () -> span("2026-12-10", "2026-12-01"));
        assertThrows(ApiException.class, () -> span("2020-01-01", "2026-12-31"));
    }

    @Test
    void itIsComparedWithTheSameNumberOfDaysBefore() {
        Span s = span("2026-12-01", "2026-12-10");
        assertEquals(new Span(LocalDate.of(2026, 11, 21), LocalDate.of(2026, 11, 30)), s.before());
        assertEquals(s.days(), s.before().days());
        assertTrue(s.has(LocalDate.of(2026, 12, 10).atTime(23, 59)));
        assertFalse(s.has(LocalDate.of(2026, 12, 11).atStartOfDay()), "Midnight belongs to the next day");
    }

    @Test
    void longPeriodsAreCountedByWeekAndByMonthWithoutLosingADay() {
        List<LocalDate> events = LocalDate.of(2025, 12, 1).datesUntil(TODAY.plusDays(1)).toList();
        Span days = span("2026-12-01", "2026-12-31"), weeks = span("2026-10-01", "2026-12-31"), months = span("2026-01-15", "2026-12-31");
        assertEquals(Report.Type.DAY, days.step());
        assertEquals(Report.Type.WEEK, weeks.step());
        assertEquals(Report.Type.MONTH, months.step());
        assertEquals(31, days.along(events).size());
        assertEquals(LocalDate.of(2026, 10, 1), weeks.along(events).get(0).get(0), "The first week is cut off");
        assertEquals(LocalDate.of(2026, 10, 5), weeks.along(events).get(1).get(0), "Weeks start on Monday");
        assertEquals(12, months.along(events).size());
        for (Span s : List.of(days, weeks, months)) assertEquals(s.days(), s.along(events).stream().mapToLong(r -> (Long) r.get(1)).sum());
        assertEquals(3L, days.averages(d -> 3).get(0).get(1));
    }

    @Test
    void theMiddleAndTheShareOfNothingAreEmpty() {
        assertNull(Maths.median(List.of()));
        assertNull(Maths.percent(0, 0));
        assertNull(Maths.average(List.of()));
        assertEquals(20L, Maths.median(List.of(500L, 10L, 20L)));
        assertEquals(15L, Maths.median(List.of(10L, 20L)));
        assertEquals(25.0, Maths.percent(1, 4));
    }

    @Test
    void namesThatDifferOnlyInCapitalLettersCountAsOne() {
        Map<String, List<String>> groups = Maths.groups(List.of("Fever", "fever ", "Cough", " ", "FEVER"), x -> x);
        assertEquals(List.of("Fever", "Cough"), List.copyOf(groups.keySet()));
        assertEquals(3, groups.get("Fever").size());
    }
}
