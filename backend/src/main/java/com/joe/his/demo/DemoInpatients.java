package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.ipd.*;
import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.nursing.*;
import com.joe.his.entity.patient.Patient;
import com.joe.his.service.BedService;
import com.joe.his.service.ReferralService;
import com.joe.his.service.billing.BillingService;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** The ward side of a stay: admission, nursing charts, medicines, orders, rounds, opinions and running charges. */
@Component
@RequiredArgsConstructor
class DemoInpatients {

    private static final Map<Integer, int[]> DOSE_HOURS = Map.of(1, new int[] {9}, 2, new int[] {8, 20}, 3, new int[] {6, 14, 22},
            4, new int[] {6, 12, 18, 23}, 6, new int[] {2, 6, 10, 14, 18, 22});
    private static final int[] VITAL_HOURS = {6, 10, 14, 18, 22};
    private static final Map<String, String> PAYERS = Map.of("CASH", "Cash", "INSURANCE", "Insurance", "CORPORATE", "Corporate", "GOVERNMENT", "Government", "NGO", "TPA");
    private static final Map<String, String> PAIN_PLACES = Map.of("CARD", "Chest", "ORTH", "Leg", "GSUR", "Abdomen", "OBGY", "Lower abdomen", "UROL", "Flank",
            "NSUR", "Head", "GAST", "Upper abdomen", "NEUR", "Head");
    private static final Set<String> CONTAGIOUS = Set.of("J44.0", "J18.9", "J18.0");

    private final DemoStore store;
    private final DemoPatients patients;
    private final DemoOrders orders;
    private final DemoTheatre theatre;
    private final DemoIcu icu;
    private final DemoInsurance insurance;
    private final DemoDeparture departure;
    private final BedService beds;
    private final BillingService billing;
    private final ReferralService referrals;

    void plan(DemoRun run, JsonNode c, boolean past) {
        DemoStay s = new DemoStay(run, c, past);
        run.at(s.in.minusMinutes(25), DemoRun.RECEPTION, s.name + ": register", () -> patients.register(run, c.get("p"), c.get("ins")));
        run.at(s.in, DemoRun.RECEPTION, s.name + ": admit", () -> admit(run, s));
        if (c.has("advance"))
            run.at(s.in.plusMinutes(12), DemoRun.CASHIER, s.name + ": advance", () -> {
                String mode = c.get("advance").get(1).asText();
                billing.collect(store.bill(s), Row.body("amount", c.get("advance").get(0).asInt(), "mode", mode,
                        "reference", "CASH".equals(mode) ? null : run.transactionNumber(), "remarks", "Advance at admission"));
            });
        run.at(s.in.plusMinutes(20), DemoRun.NURSE, s.name + ": nursing admission", () -> receive(run, s));
        rounds(run, s);
        orders(run, s);
        medicines(run, s);
        charts(run, s);
        runningCharges(run, s);
        opinions(run, s);
        insurance.plan(run, s);
        if (c.has("ot")) theatre.plan(run, s);
        icu.plan(run, s);
        if (c.has("move")) {
            Row move = Row.of(c.get("move").asText());
            run.at(s.on(move.text(0)), DemoRun.NURSE, s.name + ": change ward", () ->
                    beds.move(store.find(Admission.class, s.admissionId), store.freeBed(run, move.text(1))));
        }
        departure.plan(run, s);
    }

    // ── Admission ─────────────────────────────────────────────────────────────

    private void admit(DemoRun run, DemoStay s) {
        JsonNode c = s.c;
        s.patientId = run.id("patient", s.name);
        s.doctorId = run.id("doctor", c.get("doctor").asText());
        Bed bed = store.freeBed(run, c.get("ward").asText());
        beds.occupy(bed);
        String payerType = "CASH";
        for (JsonNode p : run.masters.get("payers")) if (p.get("code").asText().equals(c.get("p").path("payer").asText())) payerType = p.get("type").asText();
        Admission a = store.save(new Admission(), "admissionNumber", run.number("IP", HisClock.today(), 4), "patient", store.ref(Patient.class, s.patientId),
                "admissionDate", s.in, "department", store.ref(Department.class, run.id("dept", c.get("dept").asText())), "doctor", store.ref(Doctor.class, s.doctorId),
                "admissionReason", c.get("reason").asText(), "payer", PAYERS.get(payerType), "admissionType", c.get("type").asText(),
                "ward", bed.getWard(), "bed", bed, "status", Admission.Status.ADMITTED);
        s.admissionId = a.getId();
        store.save(new IpdEncounter(), "encounterNumber", run.number("IPE", HisClock.today(), 3).replace("IPE-", "IP-"), "admission", a, "patient", a.getPatient(),
                "admittingDoctor", a.getDoctor(), "admittedAt", s.in, "admissionDiagnosis", c.get("dx").asText(), "icd10Code", c.get("icd").asText(), "status", IpdEncounter.Status.ACTIVE);
        billing.openForAdmission(a.getId());
    }

    private void receive(DemoRun run, DemoStay s) {
        JsonNode c = s.c, contact = c.get("p").path("contact");
        Admission a = store.ref(Admission.class, s.admissionId);
        LocalDateTime now = HisClock.now();
        String nurse = run.nurse(now), phone = String.format("90000%05d", 50000 + run.between(1, 900));
        double[] v = vitals(run, s, now);
        String isolation = CONTAGIOUS.contains(c.get("icd").asText()) ? "Droplet" : "None";
        boolean bedBound = Set.of("Immobile", "Bed Rest").contains(c.get("mobility").asText());
        List<String> allergies = new ArrayList<>();
        Row.list(c.get("p").path("allergies")).forEach(r -> allergies.add(r.text(0) + (r.text(2) != null ? " (" + r.text(2) + ")" : "")));

        store.save(new NursePatientReception(), "admission", a, "receivedDateTime", now, "receivedBy", nurse, "sourceLocation", c.get("source").asText(),
                "patientConditionOnArrival", c.get("condition").asText(), "belongingsReceived", true, "attenderName", contact.path(0).asText(null),
                "attenderRelation", contact.path(1).asText(null), "attenderPhone", phone, "handoverNotes", c.get("reason").asText());
        store.save(new PatientIdentityVerification(), "admission", a, "patientNameVerified", true, "mrnVerified", true, "wristbandChecked", true,
                "allergyAlertChecked", true, "bedVerified", true, "verifiedBy", nurse, "verifiedDateTime", now);
        store.save(new NursingAssessment(), "admission", a, "assessedAt", now, "nurseName", nurse, "temperature", v[4], "pulse", (int) v[2], "respiratoryRate", (int) v[3],
                "bloodPressure", (int) v[0] + "/" + (int) v[1], "spo2", v[5], "painScore", (int) v[6], "weight", c.get("weight").asDouble(),
                "allergyConfirmed", !allergies.isEmpty(), "allergyDetails", allergies.isEmpty() ? "None known" : String.join(", ", allergies),
                "fallRiskScore", bedBound ? 65 : "Assisted".equals(c.get("mobility").asText()) ? 45 : 20, "bradenScore", bedBound ? 13 : 19,
                "dietType", c.get("diet").asText(), "mobilityStatus", c.get("mobility").asText(), "isolationStatus", isolation, "ivLinePresent", true,
                "catheterPresent", c.has("icu"), "drainPresent", false, "patientCondition", c.get("condition").asText(), "sourceLocation", c.get("source").asText(),
                "attendantName", contact.path(0).asText(null), "attendantRelation", contact.path(1).asText(null), "attendantPhone", phone,
                "nursingNotes", "Oriented to the ward and the call bell. Side rails up.");
        store.save(new NursingCarePlan(), "admission", a, "nursingDiagnosis", c.get("dx").asText(), "goals", "Comfortable, vitals within the target range, no falls or bed sores",
                "interventions", "Vitals as ordered, medicines on time, " + (bedBound ? "turn every 2 hours" : "help with walking"),
                "monitoringFrequency", "CRITICAL".equals(c.get("condition").asText()) ? "Every hour" : "Every 4 hours",
                "precautions", bedBound ? "Fall and pressure sore precautions" : "Fall precautions", "createdBy", nurse, "createdDateTime", now);
        if (v[6] >= 4)
            store.save(new PainAssessment(), "admission", a, "assessmentDateTime", now, "painScore", (int) v[6], "painLocation", PAIN_PLACES.getOrDefault(c.get("dept").asText(), "General"),
                    "painType", "Acute", "severity", v[6] >= 7 ? "SEVERE" : "MODERATE", "painTrigger", "Movement", "reliefMeasuresGiven", "Pain medicine as ordered, comfortable position",
                    "responseToTreatment", "Pain reduced after 30 minutes", "recordedBy", nurse);
    }

    // ── Doctors ───────────────────────────────────────────────────────────────

    private void rounds(DemoRun run, DemoStay s) {
        List<Row> rounds = Row.list(s.c.get("rounds"));
        for (int day = 0; day < rounds.size(); day++) {
            Row r = rounds.get(day);
            boolean first = day == 0, last = day == rounds.size() - 1;
            LocalDateTime at = s.on(day, 8, 30 + run.between(0, 25), 40);
            // The last note of somebody who died or walked out is written when it happened
            if (s.past && last && s.dis("deathAt").isTextual()) at = s.chartEnd.plusMinutes(2);
            if (s.past && last && "ABSCONDED".equals(s.dischargeType())) at = s.out.minusMinutes(25);
            run.at(at, s.doctorLogin(), s.name + ": round", () -> store.save(new DoctorRound(), "admission", store.ref(Admission.class, s.admissionId),
                    "doctor", store.ref(Doctor.class, s.doctorId), "roundAt", HisClock.now(), "roundType", first ? "INITIAL" : "DAILY",
                    "chiefComplaint", first ? s.c.get("reason").asText() : null, "clinicalFindings", r.text(0), "assessment", r.text(1), "plan", r.text(2)));
        }
        run.at(s.on(1, 12, 30, 0), DemoRun.NURSE, s.name + ": dietician", () -> {
            if (!HisClock.now().isAfter(s.chartEnd))
                store.save(new ProgressNote(), "admission", store.ref(Admission.class, s.admissionId), "noteAt", HisClock.now(), "noteType", "DIETICIAN", "enteredBy", "Asha Bhandary",
                        "subjective", "Appetite fair", "assessment", "Weight " + s.c.get("weight").asText() + " kg", "plan", s.c.get("diet").asText() + " diet explained to the patient and family");
        });
    }

    private void opinions(DemoRun run, DemoStay s) {
        for (Row r : Row.list(s.c.path("referrals"))) {
            LocalDateTime at = s.on(r.whole(0), 10, 40, 180);
            run.at(at, s.doctorLogin(), s.name + ": ask " + r.text(1), () -> {
                Long id = referrals.request(Row.body("patientId", s.patientId, "toDepartmentId", run.id("dept", r.text(1)), "toDoctorId", run.id("doctor", r.text(2)),
                        "priority", r.text(3), "reason", r.text(4), "clinicalSummary", s.c.get("dx").asText())).getId();
                if (r.text(5) == null) return;
                run.at(at.plusMinutes(95), DemoRun.login(r.text(2)), s.name + ": opinion of " + r.text(1), () ->
                        referrals.respond(id, Row.body("findings", "Seen at the bedside, chart and reports reviewed.", "opinion", r.text(5), "recommendations", r.text(6))));
            });
        }
    }

    // ── Orders and medicines ──────────────────────────────────────────────────

    private void orders(DemoRun run, DemoStay s) {
        String insurer = s.insured() ? payerName(run, s) : null;
        String priority = Set.of("SERIOUS", "CRITICAL").contains(s.c.get("condition").asText()) ? "URGENT" : "ROUTINE";
        int n = 0;
        for (Row lab : Row.list(s.c.path("labs")))
            run.at(s.on(lab.whole(0), 6, 30 + n++ % 20, 30 + n % 10), DemoRun.NURSE, s.name + ": " + lab.text(1), () ->
                    orders.lab(run, s.patientId, s.doctorId, lab.text(1), lab.text(2), lab.text(3), insurer, priority));
        for (Row scan : Row.list(s.c.path("scans")))
            run.at(s.on(scan.whole(0), 9, 40 + n++ % 15, 45), s.doctorLogin(), s.name + ": " + scan.text(1), () ->
                    orders.scan(run, s.patientId, s.doctorId, scan.text(1), scan.text(2), scan.text(3), s.c.get("dx").asText(), priority));
    }

    private static String payerName(DemoRun run, DemoStay s) {
        for (JsonNode p : run.masters.get("payers")) if (p.get("code").asText().equals(s.c.get("p").path("payer").asText())) return p.get("name").asText();
        return null;
    }

    /** The pharmacy sends two days of medicines at admission and the rest on the third day. */
    private void medicines(DemoRun run, DemoStay s) {
        List<Row> meds = Row.list(s.c.get("meds"));
        long nights = java.time.temporal.ChronoUnit.DAYS.between(s.in.toLocalDate(), s.chartEnd.toLocalDate());
        for (int batch = 0; batch < 2; batch++) {
            int from = batch * 2;
            // Nothing more is sent on the day a patient goes home
            if (batch > 0 && (from > nights || s.past && from == nights)) break;
            int until = batch == 0 ? 1 : (int) Math.max(3, nights);
            run.at(s.on(from, 10, 20, 35), s.doctorLogin(), s.name + ": medicines", () -> {
                List<DemoOrders.Item> items = new ArrayList<>();
                for (Row m : meds) {
                    int start = Math.max(from, firstDay(m)), end = Math.min(until, lastDay(m));
                    if (start > end) continue;
                    int days = end - start + 1;
                    items.add(new DemoOrders.Item(m.text(0), m.text(1), perDay(m.whole(3)), m.text(2), days + (days == 1 ? " day" : " days"), null,
                            DemoOrders.units(run, m.text(0), m.whole(3) * days)));
                }
                orders.prescribe(run, s.patientId, s.doctorId, null, "Inpatient – " + s.c.get("dx").asText(), items, 40);
            });
        }
    }

    private static int firstDay(Row medicine) { return Integer.parseInt(medicine.text(4).split("-", -1)[0]); }

    private static int lastDay(Row medicine) {
        String last = medicine.text(4).split("-", -1)[1];
        return last.isEmpty() ? 999 : Integer.parseInt(last);
    }

    // ── Bedside charts, written once a day ────────────────────────────────────

    private void charts(DemoRun run, DemoStay s) {
        LocalDateTime from = s.in.plusMinutes(20);
        while (from.isBefore(s.chartEnd)) {
            LocalDateTime start = from, midnight = from.toLocalDate().plusDays(1).atStartOfDay();
            LocalDateTime end = midnight.isBefore(s.chartEnd) ? midnight.minusMinutes(1) : s.chartEnd;
            run.at(end, DemoRun.NURSE, s.name + ": charts", () -> chart(run, s, start, end));
            from = midnight;
        }
    }

    private void chart(DemoRun run, DemoStay s, LocalDateTime from, LocalDateTime to) {
        Admission a = store.ref(Admission.class, s.admissionId);
        for (int hour : VITAL_HOURS) {
            LocalDateTime t = from.toLocalDate().atTime(hour, run.between(0, 12));
            if (t.isBefore(from) || t.isAfter(to)) continue;
            double[] v = vitals(run, s, t);
            boolean sugar = v[7] > 0 && (hour == 6 || hour == 18);
            store.save(new IpdVitals(), "admission", a, "recordedAt", t, "recordedBy", run.nurse(t), "bloodPressureSystolic", (int) v[0], "bloodPressureDiastolic", (int) v[1],
                    "pulse", (int) v[2], "respiratoryRate", (int) v[3], "temperature", v[4], "spo2", v[5], "painScore", (int) v[6],
                    "bloodSugar", sugar ? v[7] : null, "weight", hour == 6 ? s.c.get("weight").asDouble() : null);
        }
        for (Row m : Row.list(s.c.get("meds"))) doses(run, s, a, m, from, to);
        if (s.c.path("io").asBoolean()) fluids(run, a, from, to);
        LocalDateTime note = from.toLocalDate().atTime(16, run.between(5, 50));
        if (note.isAfter(from) && note.isBefore(to))
            store.save(new NursingObservationNote(), "admission", a, "noteDateTime", note, "shift", "AFTERNOON", "enteredBy", run.nurse(note),
                    "patientCondition", s.progress(note) > 0.6 ? "Improving" : "Stable", "observation", run.oneOf("Comfortable in bed, vitals recorded.", "Took lunch well, family with the patient.",
                            "Slept for two hours, no complaints.", "Tired after tests, resting.", "Walked to the washroom with help.", "Pain controlled after medicine."),
                    "interventionDone", "Medicines given as ordered", "doctorInformed", false, "planFollowUp", "Continue the present care");
        if (!s.past && to.equals(s.chartEnd)) {
            LocalDateTime handover = to.toLocalDate().atTime(8, 5);
            if (handover.isAfter(s.in) && handover.isBefore(to))
                store.save(new ShiftHandover(), "admission", a, "outgoingNurse", run.nurse(handover.minusHours(2)), "incomingNurse", run.nurse(handover), "shiftDate", handover.toLocalDate(),
                        "shiftTime", "MORNING", "handoverDateTime", handover, "patientCondition", s.c.get("condition").asText(), "pendingTasks", "Doctor's round, morning vitals",
                        "handoverNotes", s.c.get("dx").asText());
        }
    }

    private void doses(DemoRun run, DemoStay s, Admission a, Row m, LocalDateTime from, LocalDateTime to) {
        long day = java.time.temporal.ChronoUnit.DAYS.between(s.in.toLocalDate(), from.toLocalDate());
        if (day < firstDay(m) || day > lastDay(m)) return;
        DemoRun.Drug drug = run.drugs.get(m.text(0));
        if (drug == null) throw new IllegalStateException("Unknown medicine: " + m.text(0));
        List<LocalDateTime> times = new ArrayList<>();
        for (int hour : DOSE_HOURS.get(m.whole(3)))
            times.add(from.toLocalDate().atTime(drug.name().startsWith("Atorvastatin") ? 21 : hour, 0));
        // Somebody admitted in the evening gets the first dose at once, not the next morning
        if (day == 0 && times.stream().noneMatch(t -> t.isAfter(s.in.plusMinutes(50)))) times = List.of(s.in.plusMinutes(55).withSecond(0).withNano(0));
        for (LocalDateTime t : times) {
            boolean upcoming = !s.past && to.equals(s.chartEnd) && t.isAfter(to.minusMinutes(20));
            if (t.isBefore(s.in.plusMinutes(45)) || t.isAfter(to) && !upcoming) continue;
            boolean refused = !upcoming && run.chance(1);
            LocalDateTime given = t.plusMinutes(Math.min(run.between(0, 18), java.time.Duration.between(t, to).toMinutes()));
            store.save(new MedicationAdministration(), "admission", a, "medicationName", drug.name(), "dose", m.text(1), "route", m.text(2), "scheduledTime", t,
                    "status", upcoming ? "DUE" : refused ? "REFUSED" : "ADMINISTERED", "administeredTime", upcoming || refused ? null : given,
                    "administeredBy", upcoming ? null : run.nurse(t), "reasonIfMissed", refused ? "Patient felt sick, doctor informed" : null);
        }
    }

    private static String perDay(int doses) { return doses == 1 ? "Once a day" : doses == 2 ? "Twice a day" : doses + " times a day"; }

    private void fluids(DemoRun run, Admission a, LocalDateTime from, LocalDateTime to) {
        for (int hour : new int[] {8, 14, 20}) {
            LocalDateTime t = from.toLocalDate().atTime(hour, 0);
            if (t.isBefore(from) || t.isAfter(to)) continue;
            String nurse = run.nurse(t);
            store.save(new FluidIntakeOutput(), "admission", a, "recordedDateTime", t, "ioType", "INTAKE", "category", "IV Fluids", "volume", run.between(8, 14) * 50.0, "routeOrSource", "Peripheral IV", "recordedBy", nurse);
            store.save(new FluidIntakeOutput(), "admission", a, "recordedDateTime", t, "ioType", "INTAKE", "category", "Oral Fluids", "volume", run.between(3, 10) * 50.0, "routeOrSource", "Oral", "recordedBy", nurse);
            store.save(new FluidIntakeOutput(), "admission", a, "recordedDateTime", t, "ioType", "OUTPUT", "category", "Urine", "volume", run.between(6, 14) * 50.0, "routeOrSource", "Measured", "recordedBy", nurse);
        }
    }

    /** Systolic, diastolic, pulse, breathing rate, temperature, SpO₂, pain and blood sugar (0 = not measured) at a moment of the stay. */
    private static double[] vitals(DemoRun run, DemoStay s, LocalDateTime t) {
        JsonNode start = s.c.get("vitals").get(0), end = s.c.get("vitals").get(1);
        // Patients change fast at first and slowly later
        double f = 1 - Math.pow(1 - s.progress(t), 1.7);
        int[] noise = {4, 3, 4, 1, 0, 1, 1, 9};
        double[] v = new double[8];
        for (int i = 0; i < 8; i++) {
            if (start.path(i).isNull() || start.path(i).isMissingNode()) continue;
            double to = end.path(i).isNull() || end.path(i).isMissingNode() ? start.get(i).asDouble() : end.get(i).asDouble();
            double value = start.get(i).asDouble() + (to - start.get(i).asDouble()) * f;
            v[i] = i == 4 ? Math.round((value + run.between(-2, 2) / 10.0) * 10) / 10.0 : Math.round(value + run.between(-noise[i], noise[i]));
        }
        v[5] = Math.min(100, v[5]);
        v[6] = Math.max(0, Math.min(10, v[6]));
        return v;
    }

    // ── Charges that do not come from a chart ─────────────────────────────────

    private void runningCharges(DemoRun run, DemoStay s) {
        int n = 0;
        for (Row r : Row.list(s.c.path("extra")))
            run.at(s.on(r.whole(0), 11, 45, 90 + n++), DemoRun.CASHIER, s.name + ": " + r.text(1), () ->
                    billing.addItem(store.bill(s), Row.body("serviceId", run.id("service", r.text(1)), "quantity", r.whole(2), "serviceDate", HisClock.today().toString())));
        for (Row r : Row.list(s.c.path("procs")))
            run.at(s.on(r.whole(0), 10, 10 + n++ % 30, 110), DemoRun.NURSE, s.name + ": " + r.text(1), () -> store.save(new NursingProcedure(), "admission", store.ref(Admission.class, s.admissionId),
                    "procedureName", r.text(1), "procedureDateTime", HisClock.now(), "performedBy", run.nurse(HisClock.now()), "procedureStatus", "COMPLETED",
                    "observations", "Done without problems"));
        // The billing desk brings every running bill up to date in the morning
        LocalDateTime morning = run.now.toLocalDate().atTime(LocalTime.of(7, 30));
        if (!s.past && morning.isAfter(s.in.plusHours(1)))
            run.at(morning, DemoRun.CASHIER, s.name + ": refresh bill", () -> {
                Bill b = store.find(Bill.class, store.bill(s));
                if (BillingService.OPEN.equals(b.getStage())) billing.refresh(b.getId());
            });
    }
}
