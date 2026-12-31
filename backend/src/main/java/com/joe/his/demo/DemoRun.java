package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.PriorityQueue;
import java.util.Random;

/** One seeding run: the present moment, everything that still has to happen, and where the created records are. */
final class DemoRun {

    record Event(LocalDateTime at, int order, String user, String about, Runnable action) {}
    record Drug(Long id, String name, String strength, String form) {}

    static final String RECEPTION = "reception", NURSE = "nurse.mary", ICU_NURSE = "nurse.rekha", LAB = "lab", RADIOLOGY = "radiology",
            PHARMACY = "pharmacy", CASHIER = "cashier", INSURANCE = "insurance", MRD = "mrd";

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final String[][] WARD_NURSES = {{"Mary George", "Sunitha Raj"}, {"Blessy Mathew", "Anjali Das"}, {"Joseph Kurien", "Latha Kumari"}};
    private static final String[] ICU_NURSES = {"Rekha Pawar", "Sini Thomas", "Arun Prasad"};

    final LocalDateTime now;
    final JsonNode masters;
    final String admin;
    /** Fixed seed: every run creates the same hospital. */
    final Random random = new Random(42);
    final Map<String, Drug> drugs = new HashMap<>();
    private final Map<String, Long> ids = new HashMap<>();
    private final Map<String, Integer> counters = new HashMap<>();
    private final PriorityQueue<Event> events = new PriorityQueue<>(Comparator.comparing(Event::at).thenComparing(Event::order));

    DemoRun(LocalDateTime now, JsonNode masters, String admin) {
        this.now = now;
        this.masters = masters;
        this.admin = admin;
    }

    // ── What happens when ─────────────────────────────────────────────────────

    /** Plans an event. Whatever lies after the present has not happened yet and is left out. */
    void at(LocalDateTime when, String user, String about, Runnable action) {
        if (!when.isAfter(now)) events.add(new Event(when, next("event"), user, about, action));
    }

    Event nextEvent() { return events.poll(); }

    // ── Records created so far ────────────────────────────────────────────────

    void remember(String kind, String key, Long id) { ids.put(kind + ":" + key, id); }

    boolean knows(String kind, String key) { return ids.containsKey(kind + ":" + key); }

    Long id(String kind, String key) {
        Long id = ids.get(kind + ":" + key);
        if (id == null) throw new IllegalStateException("The demo files name an unknown " + kind + ": " + key);
        return id;
    }

    // ── Numbers and names ─────────────────────────────────────────────────────

    int next(String counter) { return counters.merge(counter, 1, Integer::sum); }

    /** Goes on after the numbers that are in the database already. */
    void continueAfter(String counter, long last) { counters.put(counter, (int) last); }

    /** Number in the format of the older modules, e.g. LAB-20250131-0042. */
    String number(String prefix, LocalDate day, int digits) {
        return prefix + "-" + day.format(DAY) + "-" + String.format("%0" + digits + "d", next(prefix));
    }

    String compactNumber(String prefix, LocalDate day) { return prefix + day.format(DAY) + String.format("%04d", next(prefix)); }

    static String login(String doctorLastName) { return "dr." + doctorLastName.toLowerCase(); }

    static int shift(LocalTime t) { return t.getHour() >= 7 && t.getHour() < 14 ? 0 : t.getHour() >= 14 && t.getHour() < 21 ? 1 : 2; }

    String nurse(LocalDateTime t) { return WARD_NURSES[shift(t.toLocalTime())][t.getDayOfMonth() % 2]; }

    /** The nurse who is signed in at this time. There is only one login for each group. */
    static String nurseLogin(LocalDateTime t) { return t.getDayOfMonth() % 2 == 0 ? NURSE : ICU_NURSE; }

    static String icuNurse(LocalDateTime t) { return ICU_NURSES[shift(t.toLocalTime())]; }

    // ── Chance ────────────────────────────────────────────────────────────────

    int between(int from, int to) { return from + random.nextInt(to - from + 1); }

    boolean chance(int percent) { return random.nextInt(100) < percent; }

    /** The login of a doctor, or the one who creates the data when this doctor has none. */
    String doctorLogin(String lastName) { return lastName != null && knows("user", login(lastName)) ? login(lastName) : admin; }

    <T> T oneOf(List<T> options) { return options.get(random.nextInt(options.size())); }

    @SafeVarargs
    final <T> T oneOf(T... options) { return options[random.nextInt(options.length)]; }

    String transactionNumber() { return "TXN" + (100000000L + random.nextInt(900000000)); }
}
