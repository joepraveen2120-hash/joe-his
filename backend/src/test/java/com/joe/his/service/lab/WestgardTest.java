package com.joe.his.service.lab;

import com.joe.his.entity.lab.LabControlRun.Outcome;
import org.junit.jupiter.api.Test;

import java.util.Collections;
import java.util.List;

import static com.joe.his.entity.lab.LabControlRun.Outcome.*;
import static org.junit.jupiter.api.Assertions.assertEquals;

/** The rules that say when a control value is still chance. The earlier values are given with the newest first. */
class WestgardTest {

    @Test
    void aValueNearTheTargetIsAccepted() {
        expect(ACCEPTED, null, 0, List.of(), List.of());
        expect(ACCEPTED, null, 2, List.of(0.4, -1.2), List.of(-1.9));
        expect(ACCEPTED, null, -2, List.of(2.0), List.of());
    }

    @Test
    void oneValueFarAwayIsAWarningAndVeryFarAwayIsRejected() {
        expect(WARNING, "1-2s", 2.01, List.of(), List.of());
        expect(WARNING, "1-2s", -3, List.of(0.1), List.of());
        expect(REJECTED, "1-3s", 3.01, List.of(), List.of());
        expect(REJECTED, "1-3s", -3.4, List.of(-2.5), List.of(2.5));
    }

    @Test
    void twoFarValuesOnTheSameSideAreRejected() {
        expect(REJECTED, "2-2s", 2.1, List.of(2.4), List.of());
        expect(REJECTED, "2-2s", -2.1, List.of(0.0), List.of(-2.2));
        expect(WARNING, "1-2s", 2.1, List.of(0.3, 2.4), List.of());
    }

    @Test
    void oppositeSidesCountOnlyWithinOneRun() {
        expect(REJECTED, "R-4s", 2.1, List.of(), List.of(-2.3));
        expect(REJECTED, "R-4s", -2.1, List.of(0.5), List.of(2.3));
        expect(WARNING, "1-2s", 2.1, List.of(-2.3), List.of());
    }

    @Test
    void aSlowDriftIsFound() {
        expect(REJECTED, "4-1s", 1.1, List.of(1.4, 1.2, 1.9), List.of());
        expect(ACCEPTED, null, 1.1, List.of(1.4, 1.0, 1.9), List.of());
        expect(ACCEPTED, null, 1.1, List.of(1.4, 1.2), List.of());
        expect(REJECTED, "10x", -0.1, Collections.nCopies(9, -0.4), List.of());
        expect(ACCEPTED, null, -0.1, Collections.nCopies(8, -0.4), List.of());
        expect(ACCEPTED, null, 0, Collections.nCopies(12, 0.4), List.of());
    }

    private static void expect(Outcome outcome, String rule, double z, List<Double> earlier, List<Double> sameRun) {
        assertEquals(new Westgard.Verdict(outcome, rule), Westgard.of(z, earlier, sameRun));
    }
}
