package com.joe.his.service.icu;

import com.joe.his.entity.icu.IcuAbg;
import com.joe.his.entity.icu.IcuFlowsheet;
import com.joe.his.util.HisClock;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Bedside arithmetic for the ICU chart. The results support the clinician's reading; they do not replace it.
 */
public final class IcuCalculator {

    private IcuCalculator() {}

    public static Integer map(Integer systolic, Integer diastolic) {
        return systolic == null || diastolic == null ? null : Math.round((systolic + 2f * diastolic) / 3);
    }

    // ── Blood gas ─────────────────────────────────────────────────────────────

    /** Fills P/F ratio, anion gap and a first interpretation. Gases in mmHg, bicarbonate in mmol/L, FiO2 in percent. */
    public static void interpret(IcuAbg g) {
        if (g.getPo2() != null && g.getFio2() != null && g.getFio2() > 0)
            g.setPfRatio((int) Math.round(g.getPo2() * 100 / g.getFio2()));
        if (g.getSodium() != null && g.getChloride() != null)
            g.setAnionGap(Math.round((g.getSodium() - g.getChloride() - g.getHco3()) * 10) / 10.0);

        List<String> out = new ArrayList<>();
        out.add(acidBase(g.getPh(), g.getPco2(), g.getHco3()));
        if (g.getAnionGap() != null && g.getAnionGap() > 12 && g.getHco3() < 22) out.add("raised anion gap");
        if (g.getPfRatio() != null) {
            if (g.getPfRatio() <= 100) out.add("severe hypoxaemia (P/F " + g.getPfRatio() + ")");
            else if (g.getPfRatio() <= 200) out.add("moderate hypoxaemia (P/F " + g.getPfRatio() + ")");
            else if (g.getPfRatio() <= 300) out.add("mild hypoxaemia (P/F " + g.getPfRatio() + ")");
        }
        if (g.getLactate() != null && g.getLactate() > 2) out.add(g.getLactate() > 4 ? "high lactate" : "raised lactate");
        g.setInterpretation(String.join(", ", out));
    }

    private static String acidBase(double ph, double pco2, double hco3) {
        boolean co2High = pco2 > 45, co2Low = pco2 < 35, bicarbLow = hco3 < 22, bicarbHigh = hco3 > 26;
        if (ph < 7.35) {
            if (co2High && bicarbLow) return "Mixed respiratory and metabolic acidosis";
            if (bicarbLow) {
                double expected = 1.5 * hco3 + 8;                     // Winter's formula, ± 2
                if (pco2 > expected + 2) return "Metabolic acidosis with inadequate respiratory compensation";
                if (pco2 < expected - 2) return "Metabolic acidosis with respiratory alkalosis";
                return "Metabolic acidosis, compensating";
            }
            if (co2High) return bicarbHigh ? "Respiratory acidosis, partly compensated" : "Acute respiratory acidosis";
            return "Acidaemia";
        }
        if (ph > 7.45) {
            if (co2Low && bicarbHigh) return "Mixed respiratory and metabolic alkalosis";
            if (co2Low) return bicarbLow ? "Respiratory alkalosis, partly compensated" : "Acute respiratory alkalosis";
            if (bicarbHigh) return co2High ? "Metabolic alkalosis, partly compensated" : "Metabolic alkalosis";
            return "Alkalaemia";
        }
        if (co2High && bicarbHigh) return "Compensated respiratory acidosis or metabolic alkalosis";
        if (co2Low && bicarbLow) return "Compensated metabolic acidosis or respiratory alkalosis";
        return "Normal acid-base balance";
    }

    // ── Severity scores ───────────────────────────────────────────────────────

    /** Allowed points per component; a component outside this list, or out of range, is rejected. */
    private static final Map<String, Map<String, int[]>> SCORES = Map.of(
            "GCS", Map.of("eye", new int[] {1, 4}, "verbal", new int[] {1, 5}, "motor", new int[] {1, 6}),
            "SOFA", Map.of("respiration", new int[] {0, 4}, "coagulation", new int[] {0, 4}, "liver", new int[] {0, 4},
                    "cardiovascular", new int[] {0, 4}, "cns", new int[] {0, 4}, "renal", new int[] {0, 4}),
            "APACHE_II", Map.ofEntries(
                    Map.entry("temperature", new int[] {0, 4}), Map.entry("map", new int[] {0, 4}), Map.entry("heartRate", new int[] {0, 4}),
                    Map.entry("respiratoryRate", new int[] {0, 4}), Map.entry("oxygenation", new int[] {0, 4}), Map.entry("ph", new int[] {0, 4}),
                    Map.entry("sodium", new int[] {0, 4}), Map.entry("potassium", new int[] {0, 4}), Map.entry("creatinine", new int[] {0, 8}),
                    Map.entry("haematocrit", new int[] {0, 4}), Map.entry("wbc", new int[] {0, 4}), Map.entry("gcs", new int[] {0, 12}),
                    Map.entry("age", new int[] {0, 6}), Map.entry("chronic", new int[] {0, 5})));

    /** @return the total, or an error naming the component that is missing or out of range */
    public static int score(String type, Map<String, Object> inputs) {
        Map<String, int[]> parts = SCORES.get(type);
        if (parts == null) throw new IllegalArgumentException("Unknown score");
        int total = 0;
        for (Map.Entry<String, int[]> part : parts.entrySet()) {
            Object v = inputs.get(part.getKey());
            int points;
            try { points = Integer.parseInt(String.valueOf(v)); }
            catch (NumberFormatException e) { throw new IllegalArgumentException("Choose a value for " + part.getKey()); }
            if (points < part.getValue()[0] || points > part.getValue()[1]) throw new IllegalArgumentException("Invalid value for " + part.getKey());
            total += points;
        }
        return total;
    }

    /** @param previous the last score of the same type, or null */
    public static String interpret(String type, int total, Integer previous) {
        int rise = previous == null ? 0 : total - previous;
        String change = rise == 0 ? "" : (rise > 0 ? ", up " : ", down ") + Math.abs(rise) + " since the last score";
        return switch (type) {
            case "GCS" -> (total <= 8 ? "Severe impairment, assess the airway" : total <= 12 ? "Moderate impairment" : total < 15 ? "Mild impairment" : "Fully alert") + change;
            case "SOFA" -> (total == 0 ? "No organ dysfunction" : "Organ dysfunction") + change + (rise >= 2 ? ": review for sepsis" : "");
            default -> (total < 10 ? "Low severity" : total < 20 ? "Moderate severity" : total < 30 ? "High severity" : "Very high severity") + change;
        };
    }

    // ── Alerts ────────────────────────────────────────────────────────────────

    /** Alarm limits. What is normal for a newborn would be an emergency in an adult, so they depend on the age. */
    public record Limits(String group, int mapLow, int spo2Low, int pulseLow, int pulseHigh, int breathsLow, int breathsHigh,
                         double temperatureLow, double temperatureHigh, int sugarLow, int sugarHigh, int urineLow) {}

    private static final Limits
            NEWBORN = new Limits("NEWBORN", 30, 90, 100, 180, 25, 65, 36, 38, 45, 200, 2),
            CHILD = new Limits("CHILD", 50, 90, 70, 170, 15, 50, 35, 39, 60, 250, 10),
            ADULT = new Limits("ADULT", 65, 90, 50, 130, 8, 30, 35, 39, 70, 250, 30);

    /** Newborn: the first 28 days. Child: under 8 years. */
    public static Limits limits(LocalDate born) {
        if (born == null) return ADULT;
        LocalDate today = HisClock.today();
        return born.isAfter(today.minusDays(29)) ? NEWBORN : born.isAfter(today.minusYears(8)) ? CHILD : ADULT;
    }

    /** Readings outside the usual ICU alarm limits. */
    public static List<String> alerts(IcuFlowsheet now, IcuFlowsheet before, Limits limits) {
        List<String> out = new ArrayList<>();
        if (now == null) return out;
        if (now.getMap() != null && now.getMap() < limits.mapLow) out.add("MAP " + now.getMap() + " (below " + limits.mapLow + ")");
        if (now.getSpo2() != null && now.getSpo2() < limits.spo2Low) out.add("SpO₂ " + trim(now.getSpo2()) + "%");
        if (now.getHeartRate() != null && (now.getHeartRate() < limits.pulseLow || now.getHeartRate() > limits.pulseHigh)) out.add("Heart rate " + now.getHeartRate());
        if (now.getRespiratoryRate() != null && (now.getRespiratoryRate() < limits.breathsLow || now.getRespiratoryRate() > limits.breathsHigh)) out.add("Resp. rate " + now.getRespiratoryRate());
        if (now.getTemperature() != null && (now.getTemperature() >= limits.temperatureHigh || now.getTemperature() < limits.temperatureLow)) out.add("Temp " + trim(now.getTemperature()) + "°C");
        if (now.getBloodSugar() != null && (now.getBloodSugar() < limits.sugarLow || now.getBloodSugar() > limits.sugarHigh)) out.add("Glucose " + trim(now.getBloodSugar()));
        if (now.getUrineMl() != null && now.getUrineMl() < limits.urineLow) out.add("Urine " + now.getUrineMl() + " mL in the last hour");
        if (before != null && now.getGcs() != null && before.getGcs() != null && before.getGcs() - now.getGcs() >= 2)
            out.add("GCS fell from " + before.getGcs() + " to " + now.getGcs());
        return out;
    }

    public static boolean overdue(IcuFlowsheet last, LocalDateTime admittedAt) {
        LocalDateTime since = last != null ? last.getRecordedAt() : admittedAt;
        return since != null && since.isBefore(HisClock.now().minusHours(2));
    }

    static String trim(double v) { return v == Math.rint(v) ? String.valueOf((long) v) : String.valueOf(v); }
}
