package com.joe.his.service.lab;

import com.joe.his.entity.lab.LabControlRun.Outcome;

import java.util.List;
import java.util.function.DoublePredicate;

/**
 * The rules of Westgard for the values of a control, counted in SD from its target:
 * is this value still chance, or does the analyser measure wrong?
 */
final class Westgard {

    record Verdict(Outcome outcome, String rule) {}

    private Westgard() {}

    /**
     * @param earlier the values of the same control before this one, the newest first, since the analyser was last put right
     * @param sameRun the values that the other levels of the control gave in the same run
     */
    static Verdict of(double z, List<Double> earlier, List<Double> sameRun) {
        if (Math.abs(z) > 3) return rejected("1-3s");
        if (Math.abs(z) > 2 && (row(z, earlier, 1, x -> far(x, z, 2)) || sameRun.stream().anyMatch(x -> far(x, z, 2)))) return rejected("2-2s");
        if (Math.abs(z) > 2 && sameRun.stream().anyMatch(x -> far(-x, z, 2))) return rejected("R-4s");
        if (Math.abs(z) > 1 && row(z, earlier, 3, x -> far(x, z, 1))) return rejected("4-1s");
        if (z != 0 && row(z, earlier, 9, x -> far(x, z, 0))) return rejected("10x");
        return Math.abs(z) > 2 ? new Verdict(Outcome.WARNING, "1-2s") : new Verdict(Outcome.ACCEPTED, null);
    }

    /** More than so many SD away, on the same side as the value. */
    private static boolean far(double x, double side, int sds) { return side > 0 ? x > sds : x < -sds; }

    private static boolean row(double z, List<Double> earlier, int many, DoublePredicate same) {
        return earlier.size() >= many && earlier.stream().limit(many).mapToDouble(Double::doubleValue).allMatch(same);
    }

    private static Verdict rejected(String rule) { return new Verdict(Outcome.REJECTED, rule); }
}
