package com.joe.his.service.reports;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.stream.Collectors;

/** Small sums the reports share. An empty list has no median and no share: the answer is null, not 0. */
final class Maths {

    static final int TOP = 10;

    private Maths() {}

    static Double percent(long part, long whole) { return whole == 0 ? null : part * 100.0 / whole; }

    static <T> long count(Collection<T> list, Predicate<T> which) { return list.stream().filter(which).count(); }

    /** The value in the middle. Unlike an average, one patient with a very long wait does not change it. */
    static Long median(List<Long> values) {
        if (values.isEmpty()) return null;
        List<Long> sorted = values.stream().sorted().toList();
        int n = sorted.size();
        return n % 2 == 1 ? sorted.get(n / 2) : Math.round((sorted.get(n / 2 - 1) + sorted.get(n / 2)) / 2.0);
    }

    static Double average(List<Long> values) { return values.isEmpty() ? null : values.stream().mapToLong(Long::longValue).average().orElseThrow(); }

    /** Minutes from one time to the other; empty when one of them is missing or they are the wrong way round. */
    static Optional<Long> minutes(LocalDateTime from, LocalDateTime to) { return from == null || to == null || to.isBefore(from) ? Optional.empty() : Optional.of(Duration.between(from, to).toMinutes()); }

    static <T> List<Long> minutes(Collection<T> list, Function<T, LocalDateTime> from, Function<T, LocalDateTime> to) { return list.stream().flatMap(x -> minutes(from.apply(x), to.apply(x)).stream()).toList(); }

    /** How often each name occurs, the most frequent first. Names that differ only in capital letters count as one. */
    static <T> Map<String, List<T>> groups(Collection<T> list, Function<T, String> name) {
        Map<String, String> written = new HashMap<>();
        Map<String, List<T>> found = new LinkedHashMap<>();
        for (T x : list) {
            String n = name.apply(x);
            if (n == null || n.isBlank()) continue;
            found.computeIfAbsent(written.computeIfAbsent(n.trim().toLowerCase(Locale.ROOT), k -> n.trim()), k -> new ArrayList<>()).add(x);
        }
        return found.entrySet().stream().sorted(Comparator.comparing((Map.Entry<String, List<T>> e) -> e.getValue().size()).reversed().thenComparing(Map.Entry::getKey))
                .collect(Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue, (a, b) -> a, LinkedHashMap::new));
    }

    /** The most frequent names with their number. */
    static <T> List<List<Object>> top(Collection<T> list, Function<T, String> name, int many) {
        return groups(list, name).entrySet().stream().limit(many).map(e -> Report.row(e.getKey(), (long) e.getValue().size())).toList();
    }
}
