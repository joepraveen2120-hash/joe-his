package com.joe.his.service.lab;

import com.joe.his.entity.lab.LabControl;
import com.joe.his.entity.lab.LabControlRun;
import com.joe.his.entity.lab.LabControlRun.Outcome;
import com.joe.his.repository.lab.LabControlRepository;
import com.joe.his.repository.lab.LabControlRunRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.ActivityService;
import com.joe.his.service.Locks;
import com.joe.his.util.ApiException;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** The daily check of the analysers with samples of a known value. After a rejected value nothing goes on until it is written down what was done. */
@Service
@RequiredArgsConstructor
public class QualityControl {

    public static final String CONTROLS = "LAB_CONTROL";

    /** STOPPED: a value was rejected and nothing is written down. REPEAT: something was done, the control has to be measured again. DUE: not measured today. */
    public enum State { STOPPED, REPEAT, DUE, WARNING, OK, UNUSED }

    public record ControlForm(String analyte, String unit, String analyser, String material, Integer level, String lotNumber, LocalDate expiryDate, Double target, Double sd, Boolean active, Long replaces) {}
    public record RunForm(Double value, LocalDateTime measuredAt, String comment) {}

    /** The levels of a control belong together when they were measured within this time. */
    private static final int SAME_RUN_MINUTES = 60;
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("d MMM, HH:mm", Locale.ENGLISH);

    private final LabControlRepository controls;
    private final LabControlRunRepository runs;
    private final ActivityService activity;
    private final PermissionGuard perm;
    private final Locks locks;

    /** Every control with its state, its last value and the values of the last days, the oldest first. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> overview(int days) {
        Map<Long, List<LabControlRun>> lately = runs.findByMeasuredAtGreaterThanEqualOrderByMeasuredAtAscIdAsc(HisClock.today().minusDays(days - 1L).atStartOfDay()).stream().collect(Collectors.groupingBy(r -> r.getControl().getId()));
        Map<Long, LabControlRun> latest = latest();
        return controls.findAllByOrderByAnalyteAscLevelAscIdDesc().stream().map(c -> {
            LabControlRun last = latest.get(c.getId());
            Map<String, Object> line = new LinkedHashMap<>();
            line.put("control", c);
            line.put("state", stateOf(c, last));
            line.put("last", last);
            line.put("runs", lately.getOrDefault(c.getId(), List.of()));
            return line;
        }).toList();
    }

    /** The controls in use that need somebody, by their state. For the home page. */
    @Transactional(readOnly = true)
    public Map<State, List<LabControl>> open() {
        Map<Long, LabControlRun> latest = latest();
        return controls.findByActiveTrueOrderById().stream().sorted(Comparator.comparing(LabControl::getAnalyte).thenComparing(LabControl::getLevel)).collect(Collectors.groupingBy(c -> stateOf(c, latest.get(c.getId()))));
    }

    private Map<Long, LabControlRun> latest() { return runs.findLatest().stream().collect(Collectors.toMap(r -> r.getControl().getId(), Function.identity(), (earlier, later) -> later)); }

    static State stateOf(LabControl c, LabControlRun last) {
        if (!Boolean.TRUE.equals(c.getActive())) return State.UNUSED;
        if (last == null) return State.DUE;
        if (last.getOutcome() == Outcome.REJECTED) return last.getAction() == null ? State.STOPPED : State.REPEAT;
        if (last.getMeasuredAt().toLocalDate().isBefore(HisClock.today())) return State.DUE;
        return last.getOutcome() == Outcome.WARNING ? State.WARNING : State.OK;
    }

    // ── Controls ──────────────────────────────────────────────────────────────

    /** @return the new control. A control of a new lot takes the place of the old one, which keeps its values. */
    @Transactional
    public LabControl create(ControlForm form) {
        LabControl old = form.replaces() == null ? null : control(form.replaces());
        if (old != null) {
            old.setActive(false);
            controls.save(old);
            activity.log(CONTROLS, old.getId(), "Replaced by lot " + form.lotNumber(), null);
        }
        LabControl c = controls.save(filled(new LabControl(), form));
        activity.log(CONTROLS, c.getId(), old == null ? "Added" : "Added in place of lot " + old.getLotNumber(), LabCatalogue.difference(Map.of(), lines(c)).replace("none → ", ""));
        return c;
    }

    @Transactional
    public LabControl update(Long id, ControlForm form) {
        LabControl c = control(id);
        Map<String, String> before = lines(c);
        if (runs.existsByControlId(id) && (!c.getAnalyte().equals(form.analyte()) || !c.getLevel().equals(form.level()) || !c.getLotNumber().equals(form.lotNumber())))
            throw ApiException.conflict("This control was measured already, so its value, level and lot stay. For another lot use \"New lot\".");
        LabControl saved = controls.save(filled(c, form));
        String changes = LabCatalogue.difference(before, lines(saved));
        if (!changes.isEmpty()) activity.log(CONTROLS, id, "Changed", changes);
        return saved;
    }

    private LabControl filled(LabControl c, ControlForm form) {
        c.setAnalyte(text(form.analyte(), 60, "what the control checks"));
        c.setAnalyser(text(form.analyser(), 100, "the analyser"));
        c.setMaterial(text(form.material(), 100, "the name of the control"));
        c.setLotNumber(text(form.lotNumber(), 50, "the lot number"));
        c.setUnit(form.unit() == null || form.unit().isBlank() ? null : form.unit().trim());
        if (form.level() == null || form.level() < 1 || form.level() > 3) throw ApiException.badRequest("Choose the level 1, 2 or 3.");
        if (form.target() == null || form.sd() == null || form.sd() <= 0) throw ApiException.badRequest("Enter the target and the SD from the sheet of the control. The SD is above 0.");
        c.setLevel(form.level());
        c.setTarget(form.target());
        c.setSd(form.sd());
        c.setExpiryDate(form.expiryDate());
        c.setActive(!Boolean.FALSE.equals(form.active()));
        if (c.getActive()) controls.findByActiveTrueOrderById().stream()
                .filter(x -> !x.getId().equals(c.getId()) && x.getAnalyte().equalsIgnoreCase(c.getAnalyte()) && x.getAnalyser().equalsIgnoreCase(c.getAnalyser()) && x.getLevel().equals(c.getLevel())).findFirst()
                .ifPresent(x -> { throw ApiException.conflict(x.getAnalyte() + " already has a control of level " + x.getLevel() + " on this analyser: lot " + x.getLotNumber() + "."); });
        return c;
    }

    // ── Values ────────────────────────────────────────────────────────────────

    /** Writes down one value and judges it. The values of one analyser take turns, because the levels are judged together. */
    @Transactional
    public LabControlRun measure(Long controlId, RunForm form) {
        LabControl c = control(controlId);
        locks.analyser(c.getAnalyser());
        if (!Boolean.TRUE.equals(c.getActive())) throw ApiException.conflict("This control is not in use any more.");
        if (form.value() == null) throw ApiException.badRequest("Enter the value.");
        LocalDateTime now = HisClock.now(), at = Objects.requireNonNullElse(form.measuredAt(), now);
        if (at.isAfter(now.plusMinutes(1))) throw ApiException.badRequest("The time lies in the future.");
        if (c.getExpiryDate() != null && c.getExpiryDate().isBefore(at.toLocalDate())) throw ApiException.conflict("Lot " + c.getLotNumber() + " has expired. Open a new lot.");
        List<LabControlRun> earlier = runs.findTop20ByControlIdOrderByMeasuredAtDescIdDesc(controlId);
        if (!earlier.isEmpty()) {
            LabControlRun last = earlier.get(0);
            if (last.getOutcome() == Outcome.REJECTED && last.getAction() == null)
                throw ApiException.conflict("The value of " + last.getMeasuredAt().format(TIME) + " was rejected. Write down first what was done about it.");
            if (at.isBefore(last.getMeasuredAt())) throw ApiException.badRequest("There is already a later value, of " + last.getMeasuredAt().format(TIME) + ".");
        }
        LabControlRun run = new LabControlRun();
        run.setControl(c);
        run.setMeasuredAt(at);
        run.setValue(form.value());
        run.setZ(z(form.value(), c));
        Westgard.Verdict verdict = Westgard.of(run.getZ(), sinceAction(earlier), otherLevels(c, at));
        run.setOutcome(verdict.outcome());
        run.setRule(verdict.rule());
        run.setMeasuredBy(perm.currentName());
        run.setComment(form.comment() == null || form.comment().isBlank() ? null : form.comment().trim());
        return runs.save(run);
    }

    @Transactional
    public LabControlRun act(Long runId, String action) {
        LabControlRun run = runs.findById(runId).orElseThrow(() -> ApiException.notFound("Control value"));
        if (action == null || action.isBlank()) throw ApiException.badRequest("Write down what was done.");
        if (run.getOutcome() != Outcome.REJECTED) throw ApiException.conflict("Only a rejected value needs an action.");
        if (run.getAction() != null) throw ApiException.conflict(run.getActionBy() + " has already written down what was done.");
        run.setAction(action.trim());
        run.setActionBy(perm.currentName());
        run.setActionAt(HisClock.now());
        return runs.save(run);
    }

    static double z(double value, LabControl c) { return BigDecimal.valueOf((value - c.getTarget()) / c.getSd()).setScale(2, RoundingMode.HALF_UP).doubleValue(); }

    /** The values since the analyser was last put right: older ones say nothing about it any more. */
    private static List<Double> sinceAction(List<LabControlRun> newestFirst) { return newestFirst.stream().takeWhile(r -> r.getAction() == null).map(LabControlRun::getZ).toList(); }

    private List<Double> otherLevels(LabControl c, LocalDateTime at) {
        return controls.findByActiveTrueOrderById().stream().filter(x -> !x.getId().equals(c.getId()) && x.getAnalyte().equalsIgnoreCase(c.getAnalyte()) && x.getAnalyser().equalsIgnoreCase(c.getAnalyser()))
                .flatMap(x -> runs.findFirstByControlIdAndMeasuredAtBetweenOrderByMeasuredAtDescIdDesc(x.getId(), at.minusMinutes(SAME_RUN_MINUTES), at.plusMinutes(SAME_RUN_MINUTES)).stream())
                .filter(r -> r.getAction() == null).map(LabControlRun::getZ).toList();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private LabControl control(Long id) { return controls.findById(id).orElseThrow(() -> ApiException.notFound("Control")); }

    private static String text(String value, int longest, String what) {
        String t = value == null ? "" : value.trim();
        if (t.isEmpty()) throw ApiException.badRequest("Enter " + what + ".");
        if (t.length() > longest) throw ApiException.badRequest("At most " + longest + " letters for " + what + ".");
        return t;
    }

    private static Map<String, String> lines(LabControl c) {
        Map<String, String> out = new LinkedHashMap<>();
        out.put("Checks", c.getAnalyte());
        out.put("Level", String.valueOf(c.getLevel()));
        out.put("Analyser", c.getAnalyser());
        out.put("Control", c.getMaterial());
        out.put("Lot", c.getLotNumber());
        out.put("Expires", c.getExpiryDate() == null ? null : c.getExpiryDate().toString());
        out.put("Target", LabCatalogue.number(c.getTarget()));
        out.put("SD", LabCatalogue.number(c.getSd()));
        out.put("Unit", c.getUnit());
        out.put("In use", Boolean.TRUE.equals(c.getActive()) ? "yes" : "no");
        out.values().removeIf(Objects::isNull);
        return out;
    }
}
