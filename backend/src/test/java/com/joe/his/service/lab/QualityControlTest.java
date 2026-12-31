package com.joe.his.service.lab;

import com.joe.his.entity.lab.LabControl;
import com.joe.his.entity.lab.LabControlRun;
import com.joe.his.entity.lab.LabControlRun.Outcome;
import com.joe.his.repository.lab.LabControlRepository;
import com.joe.his.repository.lab.LabControlRunRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.ActivityService;
import com.joe.his.service.Locks;
import com.joe.his.service.lab.QualityControl.ControlForm;
import com.joe.his.service.lab.QualityControl.RunForm;
import com.joe.his.service.lab.QualityControl.State;
import com.joe.his.util.ApiException;
import com.joe.his.util.HisClock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** A rejected control value stops the work until somebody writes down what was done and measures again. */
class QualityControlTest {

    private static final LocalDateTime SEVEN = LocalDateTime.of(2026, 12, 30, 7, 0);

    private final LabControlRepository controls = mock(LabControlRepository.class);
    private final LabControlRunRepository runs = mock(LabControlRunRepository.class);
    private final PermissionGuard perm = mock(PermissionGuard.class);
    private final QualityControl quality = new QualityControl(controls, runs, mock(ActivityService.class), perm, mock(Locks.class));
    private final List<LabControl> list = new ArrayList<>();
    private final List<LabControlRun> written = new ArrayList<>();
    private LabControl low, high;

    @BeforeEach
    void twoLevelsOfPotassium() {
        when(perm.currentName()).thenReturn("Test Technician");
        when(controls.save(any())).thenAnswer(call -> { LabControl c = call.getArgument(0); if (c.getId() == null) { c.setId(list.size() + 1L); list.add(c); } return c; });
        when(controls.findById(any())).thenAnswer(call -> list.stream().filter(c -> c.getId().equals(call.getArgument(0))).findFirst());
        when(controls.findByActiveTrueOrderById()).thenAnswer(call -> list.stream().filter(LabControl::getActive).toList());
        when(runs.save(any())).thenAnswer(call -> { LabControlRun r = call.getArgument(0); if (r.getId() == null) { r.setId(written.size() + 1L); written.add(r); } return r; });
        when(runs.findById(any())).thenAnswer(call -> written.stream().filter(r -> r.getId().equals(call.getArgument(0))).findFirst());
        when(runs.existsByControlId(any())).thenAnswer(call -> !of(call.getArgument(0)).isEmpty());
        when(runs.findTop20ByControlIdOrderByMeasuredAtDescIdDesc(any())).thenAnswer(call -> of(call.getArgument(0)).stream().limit(20).toList());
        when(runs.findFirstByControlIdAndMeasuredAtBetweenOrderByMeasuredAtDescIdDesc(any(), any(), any())).thenAnswer(call ->
                of(call.getArgument(0)).stream().filter(r -> !r.getMeasuredAt().isBefore(call.getArgument(1)) && !r.getMeasuredAt().isAfter(call.getArgument(2))).findFirst());
        low = quality.create(control(1, "L1", 4.0, 0.1, null));
        high = quality.create(control(2, "L2", 6.0, 0.2, null));
    }

    @Test
    void theDistanceIsCountedInSdWithoutRoundingErrors() {
        LabControlRun run = measure(low, 4.2, SEVEN);
        assertEquals(2.0, run.getZ());
        assertEquals(Outcome.ACCEPTED, run.getOutcome(), "exactly two SD are still accepted");
        assertEquals("Test Technician", run.getMeasuredBy());
    }

    @Test
    void afterARejectedValueComesTheActionThenAnotherValue() {
        LabControlRun bad = measure(low, 4.35, SEVEN);
        assertEquals("1-3s", bad.getRule());
        assertEquals(State.STOPPED, state(low, bad, SEVEN));
        assertTrue(refusal(() -> measure(low, 4.0, SEVEN.plusMinutes(5))).startsWith("The value of 30 Dec, 07:00 was rejected."));
        assertEquals("Write down what was done.", refusal(() -> quality.act(bad.getId(), " ")));
        quality.act(bad.getId(), "New vial opened");
        assertEquals(State.REPEAT, state(low, bad, SEVEN));
        assertTrue(refusal(() -> quality.act(bad.getId(), "Again")).startsWith("Test Technician has already"));
        LabControlRun good = measure(low, 4.02, SEVEN.plusMinutes(20));
        assertEquals(State.OK, state(low, good, SEVEN.plusMinutes(20)));
        assertEquals(State.DUE, state(low, good, SEVEN.plusDays(1)));
        assertEquals("Only a rejected value needs an action.", refusal(() -> quality.act(good.getId(), "Nothing")));
    }

    @Test
    void whatWasBeforeTheActionDoesNotCountAnyMore() {
        for (int day = 0; day < 3; day++) assertEquals(Outcome.ACCEPTED, measure(low, 4.15, SEVEN.plusDays(day)).getOutcome());
        LabControlRun drift = measure(low, 4.15, SEVEN.plusDays(3));
        assertEquals("4-1s", drift.getRule());
        quality.act(drift.getId(), "Calibrated again");
        assertEquals(Outcome.ACCEPTED, measure(low, 4.15, SEVEN.plusDays(3).plusMinutes(30)).getOutcome());
    }

    @Test
    void theLevelsOfOneRunAreJudgedTogether() {
        assertEquals("1-2s", measure(low, 3.75, SEVEN).getRule());
        assertEquals("R-4s", measure(high, 6.5, SEVEN.plusMinutes(10)).getRule());
        LabControl other = quality.create(new ControlForm("Sodium", "mEq/L", "Chemistry", "Serum", 1, "L1", null, 140.0, 1.5, true, null));
        assertEquals("1-2s", measure(other, 143.6, SEVEN.plusMinutes(12)).getRule(), "Another substance is another matter");
    }

    @Test
    void levelsOfDifferentRunsAreNotJudgedTogether() {
        measure(low, 3.75, SEVEN);
        assertEquals("1-2s", measure(high, 6.5, SEVEN.plusHours(3)).getRule());
    }

    @Test
    void noValueFromTheFutureAndNoneBeforeTheLastOne() {
        measure(low, 4.0, SEVEN);
        assertEquals("The time lies in the future.", refusal(() -> HisClock.at(SEVEN, () -> quality.measure(low.getId(), new RunForm(4.0, SEVEN.plusHours(1), null)))));
        assertTrue(refusal(() -> HisClock.at(SEVEN.plusHours(1), () -> quality.measure(low.getId(), new RunForm(4.0, SEVEN.minusHours(1), null)))).startsWith("There is already a later value"));
    }

    @Test
    void anExpiredLotIsNotMeasuredAndANewOneTakesItsPlace() {
        low.setExpiryDate(SEVEN.toLocalDate().minusDays(1));
        assertEquals("Lot L1 has expired. Open a new lot.", refusal(() -> measure(low, 4.0, SEVEN)));
        assertTrue(refusal(() -> quality.create(control(1, "L9", 4.1, 0.1, null))).startsWith("Potassium already has a control of level 1"));
        LabControl fresh = quality.create(control(1, "L9", 4.1, 0.1, low.getId()));
        assertFalse(low.getActive());
        assertTrue(fresh.getActive());
        assertEquals("This control is not in use any more.", refusal(() -> measure(low, 4.0, SEVEN)));
        assertEquals(Outcome.ACCEPTED, measure(fresh, 4.1, SEVEN).getOutcome());
    }

    @Test
    void aControlWithValuesKeepsItsLotAndLevel() {
        quality.update(low.getId(), control(1, "L1b", 4.0, 0.1, null));
        measure(low, 4.0, SEVEN);
        assertTrue(refusal(() -> quality.update(low.getId(), control(1, "L1c", 4.0, 0.1, null))).startsWith("This control was measured already"));
        assertEquals(4.05, quality.update(low.getId(), control(1, "L1b", 4.05, 0.1, null)).getTarget());
        assertTrue(refusal(() -> quality.update(low.getId(), control(1, "L1b", 4.05, 0.0, null))).startsWith("Enter the target and the SD"));
    }

    private static ControlForm control(int level, String lot, double target, double sd, Long replaces) { return new ControlForm("Potassium", "mEq/L", "Chemistry", "Serum", level, lot, LocalDate.of(2027, 6, 30), target, sd, true, replaces); }

    private LabControlRun measure(LabControl c, double value, LocalDateTime at) {
        LabControlRun[] run = new LabControlRun[1];
        HisClock.at(at, () -> run[0] = quality.measure(c.getId(), new RunForm(value, null, null)));
        return run[0];
    }

    private static State state(LabControl c, LabControlRun last, LocalDateTime now) {
        State[] state = new State[1];
        HisClock.at(now, () -> state[0] = QualityControl.stateOf(c, last));
        return state[0];
    }

    private List<LabControlRun> of(Long control) { return written.stream().filter(r -> r.getControl().getId().equals(control)).sorted(Comparator.comparing(LabControlRun::getMeasuredAt).thenComparing(LabControlRun::getId).reversed()).toList(); }

    private static String refusal(Runnable action) { return assertThrows(ApiException.class, action::run).getMessage(); }
}
