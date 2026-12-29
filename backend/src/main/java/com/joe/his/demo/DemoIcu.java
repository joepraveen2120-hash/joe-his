package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.icu.IcuDevice;
import com.joe.his.entity.icu.IcuInfusion;
import com.joe.his.entity.nursing.AbnormalFindingEscalation;
import com.joe.his.repository.icu.IcuDeviceRepository;
import com.joe.his.repository.icu.IcuInfusionRepository;
import com.joe.his.service.icu.IcuService;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;

/** An ICU stay with its hourly chart, ventilator, drips, lines, scores, rounds and talks with the family. */
@Component
@RequiredArgsConstructor
class DemoIcu {

    private static final List<String> SOFA = List.of("respiration", "coagulation", "liver", "cardiovascular", "cns", "renal"), GCS = List.of("eye", "verbal", "motor"),
            APACHE = List.of("temperature", "map", "heartRate", "respiratoryRate", "oxygenation", "ph", "sodium", "potassium", "creatinine", "haematocrit", "wbc", "gcs", "age", "chronic");

    private final DemoStore store;
    private final IcuService icu;
    private final IcuInfusionRepository infusions;
    private final IcuDeviceRepository devices;

    void plan(DemoRun run, DemoStay s) {
        for (JsonNode i : s.c.path("icu")) stay(run, s, i);
        if (s.c.has("icuRequest")) {
            JsonNode r = s.c.get("icuRequest");
            run.at(run.now.minusHours(r.get("hoursAgo").asInt()), s.doctorLogin(), s.name + ": ask for ICU bed", () -> request(run, s, r));
        }
    }

    private void request(DemoRun run, DemoStay s, JsonNode i) {
        s.icuStayId = icu.request(Row.body("admissionId", s.admissionId, "priority", i.get("priority").asText(), "reason", i.get("reason").asText(), "diagnosis", s.c.get("dx").asText(),
                "supportNeeded", i.get("support").asText(), "requestedFrom", i.get("from").asText(), "requestedBy", store.doctorName(s.doctorId))).getId();
        LocalDateTime now = HisClock.now();
        String support = i.get("support").asText().toLowerCase();
        store.save(new AbnormalFindingEscalation(), "admission", store.ref(Admission.class, s.admissionId), "escalationDateTime", now.minusMinutes(10),
                "triggerType", support.contains("vasopressor") ? "Low BP" : support.contains("ventil") || support.contains("oxygen") ? "Low SpO2" : "Altered Sensorium",
                "criticalFinding", i.get("reason").asText(), "doctorNotified", store.doctorName(s.doctorId), "notificationTime", now.minusMinutes(8), "actionTaken", "ICU bed requested",
                "acknowledgedBy", store.doctorName(s.doctorId));
    }

    private void stay(DemoRun run, DemoStay s, JsonNode i) {
        LocalDateTime start = s.on(i.get("at").asText()), end = i.has("until") ? s.on(i.get("until").get("at").asText()) : null, last = end != null ? end.minusMinutes(3) : run.now;
        String doctor = DemoRun.login(i.get("doctor").asText()), who = s.name + ": ICU ";
        run.at(start.minusMinutes(25), s.doctorLogin(), who + "request", () -> request(run, s, i));
        run.at(start, doctor, who + "admission", () -> icu.accept(s.icuStayId, Row.body("bedId", store.freeBed(run, i.get("ward").asText()).getId(), "intensivistId", run.id("doctor", i.get("doctor").asText()),
                "isolation", i.path("isolation").asText("NONE"), "codeStatus", "FULL_CODE")));

        flowsheet(run, s, i, start, last);
        for (Row r : Row.list(i.path("vent")))
            entry(run, s, after(start, s.on(r.text(0))), last, DemoRun.ICU_NURSE, "ventilation", Row.body("event", r.text(1), "support", r.text(2), "mode", r.text(3), "fio2", r.number(4),
                    "peep", r.number(5), "tidalVolume", r.number(6), "rateSet", r.number(7), "pressureSupport", r.number(8), "plateauPressure", r.number(9), "airway", r.text(10),
                    "weaningTrial", r.text(11), "remarks", r.text(12)));
        for (Row r : Row.list(i.path("inf"))) infusion(run, s, r, start, last);
        for (Row r : Row.list(i.path("dev"))) device(run, s, r, start, end, last);
        for (Row r : Row.list(i.path("abg")))
            entry(run, s, after(start, s.on(r.text(0))), last, DemoRun.ICU_NURSE, "abg", Row.body("ph", r.decimal(1), "pco2", r.decimal(2), "hco3", r.decimal(3), "po2", r.decimal(4), "fio2", r.number(5),
                    "lactate", r.decimal(6), "sodium", r.decimal(7), "potassium", r.decimal(8), "chloride", r.decimal(9), "baseExcess", r.decimal(10)));
        for (Row r : Row.list(i.path("scores")))
            entry(run, s, after(start.plusHours(1), s.on(r.whole(0), 8, 5, 0)), last, doctor, "scores", Row.body("type", r.text(1), "inputs", points(r.text(1), r.text(2))));
        for (Row r : Row.list(i.path("rounds")))
            entry(run, s, after(start.plusHours(2), s.on(r.whole(0), 9, 30, 0)), last, doctor, "rounds", Row.body("events", r.text(1), "neuro", r.text(2), "cardiovascular", r.text(3), "respiratory", r.text(4),
                    "renal", r.text(5), "gastrointestinal", r.text(6), "haematology", r.text(7), "infection", r.text(8), "plan", r.text(9), "goals", r.text(10)));
        for (Row r : Row.list(i.path("family")))
            entry(run, s, after(start.plusMinutes(100), s.on(r.whole(0), 17, 15, 0)), last, doctor, "counselling", Row.body("familyMember", r.text(1), "relation", r.text(2), "condition", r.text(3),
                    "discussion", r.text(4), "decision", r.text(5), "codeStatus", r.text(6)));
        bundles(run, s, i, start, last);

        if (end == null) return;
        JsonNode u = i.get("until");
        run.at(end, doctor, who + "end", () -> icu.end(s.icuStayId, Row.body("outcome", u.get("outcome").asText(), "transferSummary", u.get("summary").asText(),
                "transferInstructions", u.path("instructions").asText(null), "bedId", u.has("ward") ? store.freeBed(run, u.get("ward").asText()).getId() : null)));
    }

    /** Entries planned for before the patient arrived are written shortly after arrival. */
    private static LocalDateTime after(LocalDateTime earliest, LocalDateTime t) { return t.isBefore(earliest.plusMinutes(5)) ? earliest.plusMinutes(5) : t; }

    private void entry(DemoRun run, DemoStay s, LocalDateTime at, LocalDateTime last, String user, String section, Map<String, Object> body) {
        if (at.isAfter(last)) return;
        run.at(at, user, s.name + ": ICU " + section, () -> {
            if (DemoRun.ICU_NURSE.equals(user)) body.put("recordedBy", DemoRun.icuNurse(at));
            icu.addEntry(s.icuStayId, section, body);
        });
    }

    // ── Hourly chart ──────────────────────────────────────────────────────────

    /** Every hour in the last two days, every second hour before that. */
    private void flowsheet(DemoRun run, DemoStay s, JsonNode i, LocalDateTime start, LocalDateTime last) {
        JsonNode keys = i.get("flow");
        double all = Math.max(1, Duration.between(start, last).toMinutes());
        boolean sedated = Row.list(i.path("inf")).stream().anyMatch(r -> "SEDATIVE".equals(r.text(2)));
        for (LocalDateTime t = start.truncatedTo(ChronoUnit.HOURS).plusHours(1); !t.isAfter(last); t = t.plusHours(1)) {
            if (t.isBefore(last.minusHours(48)) && t.getHour() % 2 == 1) continue;
            double[] v = at(keys, Duration.between(start, t).toMinutes() / all);
            int hours = t.isBefore(last.minusHours(48)) ? 2 : 1;
            entry(run, s, t, last, DemoRun.ICU_NURSE, "flowsheet", Row.body("heartRate", near(run, v[1], 3), "systolic", near(run, v[2], 4), "diastolic", near(run, v[3], 3), "respiratoryRate", near(run, v[4], 1),
                    "spo2", Math.min(100, near(run, v[5], 1)), "temperature", Math.round((v[6] + run.between(-1, 1) / 10.0) * 10) / 10.0, "gcs", v[7] < 0 ? null : (int) Math.round(v[7]),
                    "urineMl", Math.max(0, near(run, v[8] * hours, 8)), "intakeMl", Math.max(0, near(run, v[9] * hours, 10)), "pupils", t.getHour() % 4 == 0 ? "Equal, reacting" : null,
                    "rass", sedated && t.getHour() % 4 == 0 && v[7] >= 0 ? sedation(v[7]) : null));
        }
    }

    /** Sedation depth (RASS) that fits the level of consciousness. */
    private static int sedation(double gcs) { return gcs <= 5 ? -4 : gcs <= 7 ? -3 : gcs <= 9 ? -2 : gcs <= 12 ? -1 : 0; }

    private static int near(DemoRun run, double value, int spread) { return (int) Math.round(value) + run.between(-spread, spread); }

    /** Values between two key moments of the stay. */
    private static double[] at(JsonNode keys, double f) {
        JsonNode before = keys.get(0), next = keys.get(keys.size() - 1);
        for (JsonNode k : keys) {
            if (k.get(0).asDouble() <= f) before = k;
            else { next = k; break; }
        }
        double span = next.get(0).asDouble() - before.get(0).asDouble(), part = span <= 0 ? 0 : (f - before.get(0).asDouble()) / span;
        double[] v = new double[10];
        for (int i = 1; i < 10; i++)
            v[i] = before.get(i).isNull() || next.get(i).isNull() ? -1 : before.get(i).asDouble() + (next.get(i).asDouble() - before.get(i).asDouble()) * part;
        return v;
    }

    // ── Drips and lines ───────────────────────────────────────────────────────

    /** "at|drug|category|concentration|rate|unit|target|hours:new rate,…|hours until stopped" */
    private void infusion(DemoRun run, DemoStay s, Row r, LocalDateTime start, LocalDateTime last) {
        LocalDateTime at = after(start, s.on(r.text(0)));
        entry(run, s, at, last, DemoRun.ICU_NURSE, "infusions", Row.body("drug", r.text(1), "category", r.text(2), "concentration", r.text(3), "rate", r.decimal(4), "rateUnit", r.text(5), "target", r.text(6)));
        LocalDateTime stop = r.text(8) == null ? null : at.plusHours(r.whole(8));
        if (r.text(7) != null)
            for (String change : r.text(7).split(",")) {
                String[] c = change.split(":");
                LocalDateTime t = at.plusHours(Integer.parseInt(c[0].trim()));
                if (t.isBefore(last) && (stop == null || t.isBefore(stop)))
                    run.at(t, DemoRun.ICU_NURSE, s.name + ": change " + r.text(1), () -> icu.changeInfusion(s.icuStayId, running(s, r.text(1)), Row.body("rate", c[1].trim())));
            }
        if (stop != null && stop.isBefore(last))
            run.at(stop, DemoRun.ICU_NURSE, s.name + ": stop " + r.text(1), () -> icu.changeInfusion(s.icuStayId, running(s, r.text(1)), Row.body("stop", true)));
    }

    private Long running(DemoStay s, String drug) {
        return infusions.findByStayIdOrderByRecordedAtDescIdDesc(s.icuStayId).stream().filter(x -> x.getDrug().equals(drug) && x.getStoppedAt() == null)
                .map(IcuInfusion::getId).findFirst().orElseThrow(() -> new IllegalStateException(drug + " is not running"));
    }

    /** "at|type|site|size|hours until removed|reason". Whatever is still in at the end of the stay is taken out then. */
    private void device(DemoRun run, DemoStay s, Row r, LocalDateTime start, LocalDateTime end, LocalDateTime last) {
        LocalDateTime inserted = s.on(r.text(0)), charted = after(start, inserted);
        entry(run, s, charted, last, DemoRun.ICU_NURSE, "devices", Row.body("type", r.text(1), "site", r.text(2), "size", r.text(3), "insertedAt", inserted.toString(),
                "insertedBy", inserted.isBefore(start) ? "Emergency team" : "ICU team"));
        LocalDateTime out = r.text(4) != null ? inserted.plusHours(r.whole(4)) : null;
        if (end != null && (out == null || !out.isBefore(end))) out = end.minusMinutes(2);
        if (out == null || out.isAfter(run.now)) return;
        run.at(out, DemoRun.ICU_NURSE, s.name + ": remove " + r.text(1), () -> icu.removeDevice(s.icuStayId, devices.findByStayIdOrderByRecordedAtDescIdDesc(s.icuStayId).stream()
                        .filter(d -> d.getType().equals(r.text(1)) && d.getRemovedAt() == null).map(IcuDevice::getId).findFirst().orElseThrow(),
                Row.body("removalReason", r.text(5) != null ? r.text(5) : "No longer needed")));
    }

    // ── Scores and checklists ─────────────────────────────────────────────────

    private static Map<String, Object> points(String type, String values) {
        List<String> names = switch (type) { case "SOFA" -> SOFA; case "GCS" -> GCS; default -> APACHE; };
        String[] v = values.split(",");
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < names.size(); i++) out.put(names.get(i), Integer.valueOf(v[i].trim()));
        return out;
    }

    private void bundles(DemoRun run, DemoStay s, JsonNode i, LocalDateTime start, LocalDateTime last) {
        Set<String> lines = new HashSet<>();
        Row.list(i.path("dev")).forEach(r -> lines.add(r.text(1)));
        boolean tube = lines.contains("ENDOTRACHEAL_TUBE"), central = lines.contains("CENTRAL_LINE") || lines.contains("DIALYSIS_CATHETER"), catheter = lines.contains("URINARY_CATHETER");
        for (LocalDateTime day = start.toLocalDate().atStartOfDay(); !day.isAfter(last); day = day.plusDays(1))
            for (int hour : new int[] {11, 23}) {
                LocalDateTime t = day.plusHours(hour);
                if (t.isBefore(start.plusHours(2))) continue;
                Map<String, Object> items = new LinkedHashMap<>();
                items.put("headUp30", true);
                items.put("oralCare", !run.chance(8));
                items.put("sedationBreak", tube ? hour == 11 && !run.chance(20) : null);
                items.put("cuffPressure", tube ? !run.chance(15) : null);
                items.put("ulcerPrevention", true);
                items.put("clotPrevention", !run.chance(6));
                items.put("centralLineCare", central ? !run.chance(10) : null);
                items.put("centralLineNeeded", central ? true : null);
                items.put("catheterCare", catheter ? !run.chance(10) : null);
                items.put("catheterNeeded", catheter ? true : null);
                items.put("turning", !run.chance(12));
                items.put("eyeCare", tube ? !run.chance(15) : null);
                entry(run, s, t, last, DemoRun.ICU_NURSE, "bundles", new HashMap<>(Map.of("shift", hour == 11 ? "MORNING" : "NIGHT", "items", items)));
            }
    }
}
