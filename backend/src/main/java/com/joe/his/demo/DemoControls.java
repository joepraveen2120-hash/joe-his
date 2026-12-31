package com.joe.his.demo;

import com.joe.his.entity.lab.LabControl;
import com.joe.his.entity.lab.LabControlRun;
import com.joe.his.entity.lab.LabControlRun.Outcome;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.lab.LabControlRepository;
import com.joe.his.service.lab.QualityControl;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Random;

/**
 * Thirty days of quality control for the demo laboratory. Most analysers are quiet. One had an air bubble, one drifted
 * until it was calibrated again, one stands still today and waits for somebody, and two were not measured yet.
 */
@Component
@RequiredArgsConstructor
public class DemoControls {

    static final String CHEMISTRY = "Chemistry analyser", CELLS = "Cell counter";
    private static final String CLOTTING = "Clotting analyser", IMMUNOLOGY = "Immunology analyser";
    private static final int DAYS = 30;

    /** decimals: how exactly the analyser shows the value. */
    private record Plan(String analyte, String unit, String analyser, String material, int level, String lot, double target, double sd, int decimals) {}

    private static final List<Plan> PLANS = List.of(
            new Plan("Potassium", "mEq/L", CHEMISTRY, "Chemistry control serum", 1, "CS1-2609", 4.05, 0.09, 2), new Plan("Potassium", "mEq/L", CHEMISTRY, "Chemistry control serum", 2, "CS2-2609", 6.3, 0.13, 2),
            new Plan("Sodium", "mEq/L", CHEMISTRY, "Chemistry control serum", 1, "CS1-2609", 140, 1.5, 0), new Plan("Sodium", "mEq/L", CHEMISTRY, "Chemistry control serum", 2, "CS2-2609", 118, 1.4, 1),
            new Plan("Creatinine", "mg/dL", CHEMISTRY, "Chemistry control serum", 1, "CS1-2609", 1.02, 0.04, 2), new Plan("Creatinine", "mg/dL", CHEMISTRY, "Chemistry control serum", 2, "CS2-2609", 4.85, 0.15, 2),
            new Plan("Glucose", "mg/dL", CHEMISTRY, "Chemistry control serum", 1, "CS1-2609", 92, 2.3, 1), new Plan("Glucose", "mg/dL", CHEMISTRY, "Chemistry control serum", 2, "CS2-2609", 286, 6.2, 0),
            new Plan("Urea", "mg/dL", CHEMISTRY, "Chemistry control serum", 1, "CS1-2609", 32, 1.2, 1),
            new Plan("Haemoglobin", "g/dL", CELLS, "Control blood", 1, "CB1-2611", 7.9, 0.15, 1), new Plan("Haemoglobin", "g/dL", CELLS, "Control blood", 2, "CB2-2611", 14.1, 0.22, 1),
            new Plan("White cells", "×10³/µL", CELLS, "Control blood", 2, "CB2-2611", 7.4, 0.24, 1),
            new Plan("Platelets", "×10³/µL", CELLS, "Control blood", 1, "CB1-2611", 64, 4.1, 0), new Plan("Platelets", "×10³/µL", CELLS, "Control blood", 2, "CB2-2611", 231, 8.4, 0),
            new Plan("INR", null, CLOTTING, "Control plasma", 1, "CP1-2608", 1.03, 0.05, 2), new Plan("INR", null, CLOTTING, "Control plasma", 2, "CP2-2608", 2.9, 0.13, 2),
            new Plan("Troponin I", "ng/mL", IMMUNOLOGY, "Immunology control", 1, "IC1-2610", 0.052, 0.003, 3), new Plan("TSH", "mIU/L", IMMUNOLOGY, "Immunology control", 1, "IC1-2610", 1.94, 0.09, 2),
            new Plan("CRP", "mg/L", IMMUNOLOGY, "Immunology control", 1, "IC1-2610", 8.6, 0.42, 1));

    private final QualityControl quality;
    private final LabControlRepository controls;
    private final AppUserRepository users;

    /** For a demo hospital that was made before there was a quality control. A real hospital enters its own controls. */
    @Transactional
    public boolean addWhenMissing() {
        if (controls.count() > 0 || !users.existsByEmailEndingWith(DemoMasters.EMAIL_DOMAIN)) return false;
        create(HisClock.now());
        return true;
    }

    @Transactional
    public void create(LocalDateTime now) {
        SecurityContext caller = SecurityContextHolder.getContext(), laboratory = SecurityContextHolder.createEmptyContext();
        laboratory.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(DemoRun.LAB, null, List.of()));
        SecurityContextHolder.setContext(laboratory);
        // In the first hours of a day nothing is measured yet: the last round is that of yesterday
        LocalDate last = now.toLocalTime().isBefore(LocalTime.of(8, 30)) ? now.toLocalDate().minusDays(1) : now.toLocalDate(), first = last.minusDays(DAYS - 1L);
        Random random = new Random(7);
        try {
            for (Plan p : PLANS) {
                LabControl[] c = new LabControl[1];
                HisClock.at(first.atTime(6, 30), () -> c[0] = quality.create(new QualityControl.ControlForm(p.analyte, p.unit, p.analyser, p.material, p.level, p.lot, last.plusDays(p.analyser.equals(CLOTTING) ? 19 : 150), p.target, p.sd, true, null)));
                boolean putRight = false;
                for (LocalDate day = first; !day.isAfter(last); day = day.plusDays(1)) {
                    int ago = (int) (last.toEpochDay() - day.toEpochDay());
                    if (ago == 0 && p.analyser.equals(IMMUNOLOGY)) break;
                    LocalDateTime at = day.atTime(p.analyser.equals(CHEMISTRY) ? 7 : p.analyser.equals(CELLS) ? 7 : 8, p.analyser.equals(CELLS) ? 35 : 5).plusMinutes(random.nextInt(9) + p.level * 4L);
                    double chance = Math.clamp(random.nextGaussian() * 0.85, -1.9, 1.9);
                    LabControlRun run = measure(c[0], p, at, special(p, ago, putRight, chance));
                    if (run.getOutcome() != Outcome.REJECTED || ago == 0) continue;
                    putRight = true;
                    HisClock.at(at.plusMinutes(18), () -> quality.act(run.getId(), done(run)));
                    measure(c[0], p, at.plusMinutes(31), chance * 0.4);
                }
            }
        } finally {
            SecurityContextHolder.setContext(caller);
        }
    }

    /** Where the value of this day lies, in SD: by chance, or as the story of the demo wants it. */
    private static double special(Plan p, int ago, boolean putRight, double chance) {
        String key = p.analyte + p.level;
        if (key.equals("Glucose1") && ago == 21) return 3.5;
        if (key.equals("Creatinine2") && ago <= 13 && !putRight) return 1.45 + chance * 0.2;
        if (key.equals("Sodium2") && ago <= 1) return ago == 1 ? 2.3 : 2.6;
        if (key.equals("Sodium1") && ago <= 1) return 0.4;
        if (key.equals("Platelets1") && ago <= 1) return ago == 1 ? 0.3 : -2.2;
        return chance;
    }

    private static String done(LabControlRun run) {
        return switch (run.getRule()) {
            case "1-3s" -> "Air bubble in the line of the reagent. Line cleaned, control measured again.";
            case "4-1s", "10x" -> "Slow drift. Analyser calibrated again with a new calibrator, control measured again.";
            default -> "New vial of the control opened, control measured again.";
        };
    }

    private LabControlRun measure(LabControl c, Plan p, LocalDateTime at, double sds) {
        double value = BigDecimal.valueOf(p.target + sds * p.sd).setScale(p.decimals, RoundingMode.HALF_UP).doubleValue();
        LabControlRun[] run = new LabControlRun[1];
        HisClock.at(at, () -> run[0] = quality.measure(c.getId(), new QualityControl.RunForm(value, null, null)));
        return run[0];
    }
}
