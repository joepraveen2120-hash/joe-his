package com.joe.his.service.lab;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.joe.his.entity.common.ActivityLog;
import com.joe.his.entity.lab.LabLimits;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.lab.LabTest;
import com.joe.his.entity.lab.LabTestPart;
import com.joe.his.repository.LabOrderRepository;
import com.joe.his.repository.lab.LabLimitsRepository;
import com.joe.his.repository.lab.LabTestRepository;
import com.joe.his.service.ActivityService;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.*;
import java.util.function.Function;
import java.util.function.ToIntFunction;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** The tests of the laboratory and its time limits. Every page takes names, units, normal and dangerous values from here. */
@Service
@RequiredArgsConstructor
public class LabCatalogue {

    /** Where the changes stand in the activity log. */
    public static final String TESTS = "LAB_TEST", LIMITS = "LAB_LIMITS";

    /** What a form sends. Empty numbers mean: no limit. */
    public record TestForm(String name, String kind, String sampleType, String expected, Integer limitMinutes, Boolean active, List<LabTestPart> parts) {}
    public record LimitsForm(Integer statMinutes, Integer urgentMinutes, Integer routineMinutes, Integer callMinutes) {}

    /** Orders of these kinds go other ways: scans to the radiology, procedures to the nurses. */
    private static final Set<String> OTHER_KINDS = Set.of("radiology", "procedures");
    private static final int LONGEST = 60 * 24 * 60, CULTURE = 3 * 24 * 60;

    private static final String NUMBER = "(\\d+(?:\\.\\d+)?)", RANGE = "(?:" + NUMBER + "-" + NUMBER + "|[<>] " + NUMBER + ")";
    private static final Pattern NORMAL = Pattern.compile(RANGE), BY_SEX = Pattern.compile("M (" + RANGE + "), F (" + RANGE + ")");
    /** Written results are read again by these names: "K 4.1, Total protein 6.8". */
    private static final Pattern SHORT_NAME = Pattern.compile("[A-Za-z][\\w./()-]*(?: [A-Za-z][\\w./()-]*)*");

    /** One value in a written result: "Urea 126". */
    private static final Pattern VALUE = Pattern.compile("(.+?):?\\s+(\\d+(?:\\.\\d+)?)");

    private final LabTestRepository tests;
    private final LabLimitsRepository limits;
    private final LabOrderRepository orders;
    private final ActivityService activity;
    private final ObjectMapper json;

    public List<LabTest> all() { return tests.findAllByOrderByIdAsc(); }

    public LabLimits limits() { return limits.findById(LabLimits.ONLY).orElseGet(LabLimits::new); }

    /** How many minutes an order may take: the limit of its test, otherwise that of its priority. A culture needs days, also when it is not in the catalogue. */
    public ToIntFunction<LabOrder> minutes() {
        LabLimits byPriority = limits();
        Map<String, LabTest> known = byName();
        return o -> {
            LabTest test = known.get(o.getTestName().trim().toLowerCase());
            if (test != null && test.getLimitMinutes() != null) return test.getLimitMinutes();
            return test == null && "Microbiology".equals(o.getTestCategory()) ? CULTURE : byPriority.of(o.getPriority());
        };
    }

    /** Results as people read them, every value with its full name and unit: "K 5.0, Na 133" of a panel is "Potassium 5.0 mEq/L, Sodium 133 mEq/L". */
    public Function<LabOrder, String> written() {
        Map<String, LabTest> known = byName();
        return o -> {
            String text = o.getResult() == null ? "" : o.getResult().trim();
            LabTest test = known.get(o.getTestName().trim().toLowerCase());
            if (test != null && test.getParts().size() > 1) {
                List<String> values = Arrays.stream(text.split("\\s*,\\s*")).map(value -> written(value, test)).toList();
                if (values.stream().noneMatch(Objects::isNull)) return String.join(", ", values);
            }
            return text.isEmpty() ? text : withUnit(text, o.getUnit());
        };
    }

    /** One value of a panel, or null when it is something else. */
    private static String written(String value, LabTest test) {
        Matcher m = VALUE.matcher(value);
        if (!m.matches()) return null;
        return test.getParts().stream().filter(p -> m.group(1).equalsIgnoreCase(p.getPart())).findFirst()
                .map(p -> (p.getName() != null ? p.getName() : p.getPart()) + " " + withUnit(m.group(2), p.getUnit())).orElse(null);
    }

    private static String withUnit(String value, String unit) { return unit == null || unit.isBlank() ? value : value + ("%".equals(unit.trim()) ? "" : " ") + unit.trim(); }

    private Map<String, LabTest> byName() {
        Map<String, LabTest> known = new HashMap<>();
        all().forEach(t -> Stream.concat(Stream.of(t.getName()), t.getOldNames().stream()).forEach(name -> known.putIfAbsent(name.toLowerCase(), t)));
        return known;
    }

    @Transactional
    public LabTest create(TestForm form) {
        LabTest test = tests.save(filled(new LabTest(), form));
        activity.log(TESTS, test.getId(), "Added to the catalogue", String.join("; ", lines(test).entrySet().stream().map(e -> e.getKey() + ": " + e.getValue()).toList()));
        return test;
    }

    @Transactional
    public LabTest update(Long id, TestForm form) {
        LabTest test = tests.findById(id).orElseThrow(() -> ApiException.notFound("Test"));
        Map<String, String> before = lines(test);
        if (form.name() != null && !form.name().trim().equals(test.getName()) && orders.existsByTestName(test.getName()))
            throw ApiException.conflict("Orders were written for \"" + test.getName() + "\", so the name stays. For another name make a new test and stop using this one.");
        LabTest saved = tests.save(filled(test, form));
        String changes = difference(before, lines(saved));
        if (!changes.isEmpty()) activity.log(TESTS, id, "Changed", changes);
        return saved;
    }

    @Transactional
    public LabLimits setLimits(LimitsForm form) {
        LabLimits all = limits();
        Map<String, String> before = lines(all);
        all.setStatMinutes(minutes(form.statMinutes(), "STAT orders"));
        all.setUrgentMinutes(minutes(form.urgentMinutes(), "urgent orders"));
        all.setRoutineMinutes(minutes(form.routineMinutes(), "routine orders"));
        all.setCallMinutes(minutes(form.callMinutes(), "critical results"));
        if (all.getStatMinutes() > all.getUrgentMinutes() || all.getUrgentMinutes() > all.getRoutineMinutes())
            throw ApiException.badRequest("STAT orders cannot have more time than urgent ones, and urgent ones not more than routine ones.");
        LabLimits saved = limits.save(all);
        String changes = difference(before, lines(saved));
        if (!changes.isEmpty()) activity.log(LIMITS, LabLimits.ONLY, "Changed", changes);
        return saved;
    }

    public List<ActivityLog> changes(Long testId) { return activity.timeline(TESTS, testId); }

    /** The usual tests of a hospital, for a database that has none yet. */
    @Transactional
    public int fillWhenEmpty() {
        if (tests.count() > 0) return 0;
        try (var in = new ClassPathResource("lab/tests.json").getInputStream()) {
            return tests.saveAll(json.readValue(in, new TypeReference<List<LabTest>>() {})).size();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    // ── Checks ────────────────────────────────────────────────────────────────

    private LabTest filled(LabTest test, TestForm form) {
        String name = text(form.name(), 100, "The name"), kind = text(form.kind(), 100, "The kind");
        if (name == null) throw ApiException.badRequest("Enter the name of the test.");
        if (kind == null) throw ApiException.badRequest("Choose the kind of test.");
        if (OTHER_KINDS.contains(kind.toLowerCase())) throw ApiException.badRequest("Tests of the kind \"" + kind + "\" do not go to the laboratory.");
        tests.findAllByOrderByIdAsc().stream().filter(other -> !other.getId().equals(test.getId()))
                .filter(other -> Stream.concat(Stream.of(other.getName()), other.getOldNames().stream()).anyMatch(name::equalsIgnoreCase)).findFirst()
                .ifPresent(other -> { throw ApiException.conflict("There is already a test with this name: " + other.getName() + "."); });

        List<LabTestPart> parts = Optional.ofNullable(form.parts()).orElse(List.of()).stream().map(p -> checked(p, form.parts().size() > 1))
                .map(p -> p.equals(new LabTestPart()) ? new LabTestPart(null, name, null, null, null, null) : p).toList();   // a line without any value would not be saved
        Set<String> names = new HashSet<>();
        for (LabTestPart p : parts) if (parts.size() > 1 && !names.add(p.getPart().toLowerCase())) throw ApiException.badRequest("The short name " + p.getPart() + " is there twice.");
        String expected = parts.isEmpty() ? text(form.expected(), 200, "The expected result") : null;
        if (parts.isEmpty() && expected == null) throw ApiException.badRequest("Enter what is measured, or which result in words is expected.");

        test.setName(name);
        test.setKind(kind);
        test.setSampleType(text(form.sampleType(), 50, "The sample"));
        test.setExpected(expected);
        test.setLimitMinutes(form.limitMinutes() == null ? null : minutes(form.limitMinutes(), "this test"));
        test.setActive(!Boolean.FALSE.equals(form.active()));
        if (!parts.equals(test.getParts())) { test.getParts().clear(); test.getParts().addAll(parts); }
        return test;
    }

    private static LabTestPart checked(LabTestPart p, boolean many) {
        String part = many ? text(p.getPart(), 30, "The short name") : null, name = text(p.getName(), 60, "The name of a value"), normal = text(p.getNormal(), 60, "The normal range");
        if (many && part == null) throw ApiException.badRequest("Every value of a panel needs a short name, like K.");
        if (many && !SHORT_NAME.matcher(part).matches()) throw ApiException.badRequest("The short name " + part + " cannot be used. It starts with a letter and has no comma.");
        String what = name != null ? name : part != null ? part : "the value";
        if (normal != null && !isRange(normal)) throw ApiException.badRequest("The normal range of " + what + " is not right. Write it like 3.5-5.0, < 200, > 40 or M 13-17, F 12-15.");
        if (p.getCriticalLow() != null && p.getCriticalHigh() != null && p.getCriticalLow() >= p.getCriticalHigh())
            throw ApiException.badRequest("The critical limits of " + what + " are the wrong way round.");
        return new LabTestPart(part, Objects.equals(name, part) ? null : name, text(p.getUnit(), 30, "The unit"), normal, p.getCriticalLow(), p.getCriticalHigh());
    }

    static boolean isRange(String text) {
        Matcher both = BY_SEX.matcher(text);
        return both.matches() ? rises(both.group(1)) && rises(both.group(5)) : NORMAL.matcher(text).matches() && rises(text);
    }

    private static boolean rises(String range) {
        Matcher m = NORMAL.matcher(range);
        return m.matches() && (m.group(1) == null || Double.parseDouble(m.group(1)) < Double.parseDouble(m.group(2)));
    }

    private static int minutes(Integer value, String what) {
        if (value == null || value < 5 || value > LONGEST) throw ApiException.badRequest("The time for " + what + " must be between 5 minutes and 60 days.");
        return value;
    }

    private static String text(String value, int longest, String what) {
        String t = value == null ? "" : value.trim();
        if (t.length() > longest) throw ApiException.badRequest(what + " can have at most " + longest + " letters.");
        return t.isEmpty() ? null : t;
    }

    // ── What was changed, in words ────────────────────────────────────────────

    private static Map<String, String> lines(LabTest t) {
        Map<String, String> out = new LinkedHashMap<>();
        out.put("Name", t.getName());
        out.put("Kind", t.getKind());
        out.put("Sample", t.getSampleType());
        out.put("Expected", t.getExpected());
        out.put("Time limit", t.getLimitMinutes() == null ? null : span(t.getLimitMinutes()));
        out.put("In use", Boolean.TRUE.equals(t.getActive()) ? "yes" : "no");
        for (LabTestPart p : t.getParts()) {
            String what = p.getName() != null ? p.getName() : p.getPart() != null ? p.getPart() : t.getName();
            out.put(what + " unit", p.getUnit());
            out.put(what + " normal", p.getNormal());
            out.put(what + " critical below", number(p.getCriticalLow()));
            out.put(what + " critical above", number(p.getCriticalHigh()));
        }
        out.values().removeIf(Objects::isNull);
        return out;
    }

    private static Map<String, String> lines(LabLimits l) {
        Map<String, String> out = new LinkedHashMap<>();
        out.put("STAT", span(l.getStatMinutes()));
        out.put("Urgent", span(l.getUrgentMinutes()));
        out.put("Routine", span(l.getRoutineMinutes()));
        out.put("Critical result told", span(l.getCallMinutes()));
        return out;
    }

    static String difference(Map<String, String> before, Map<String, String> after) {
        return Stream.concat(before.keySet().stream(), after.keySet().stream()).distinct().filter(k -> !Objects.equals(before.get(k), after.get(k)))
                .map(k -> k + ": " + before.getOrDefault(k, "none") + " → " + after.getOrDefault(k, "none")).collect(Collectors.joining("; "));
    }

    static String number(Double n) { return n == null ? null : n == Math.rint(n) && Math.abs(n) < 1e12 ? String.valueOf(n.longValue()) : String.valueOf(n); }

    private static String span(int minutes) {
        return minutes % 1440 == 0 && minutes > 1440 ? minutes / 1440 + " days" : minutes % 60 == 0 ? minutes / 60 + " h" : minutes + " min";
    }
}
