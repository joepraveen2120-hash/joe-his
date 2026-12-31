package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.clinical.Consultation;
import com.joe.his.entity.clinical.Vitals;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import com.joe.his.service.FollowUpService;
import com.joe.his.service.billing.BillingService;
import com.joe.his.util.BodyMapper;
import com.joe.his.util.HisClock;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Consumer;

/** OPD visits: booking, check-in, triage, consultation, orders, pharmacy, payment and the review that follows. */
@Component
@RequiredArgsConstructor
class DemoOutpatients {

    private static final Set<String> WOMEN_ONLY = Set.of("anc", "pcos", "breastlump");
    private static final Map<String, Integer> PER_DAY = Map.of("Once daily (OD)", 1, "Twice daily (BD)", 2, "Three times daily (TID)", 3, "Four times daily (QID)", 4,
            "Every 6 hours (Q6H)", 4, "Every 8 hours (Q8H)", 3, "Every 12 hours (Q12H)", 2, "At bedtime (HS)", 1, "Before meals (AC)", 3, "After meals (PC)", 3);
    private static final Map<String, Integer> DAYS = Map.of("1 day", 1, "2 days", 2, "3 days", 3, "5 days", 5, "7 days", 7, "10 days", 10, "14 days", 14,
            "1 month", 30, "2 months", 60, "3 months", 90);
    /** Minutes from now at which today's extra patients are seen: some are done, some are still to come. */
    private static final int[] TODAY = {-265, -205, -140, -80, 70, 130};
    /** The same for the regular patients who come today, by their place in the queue. */
    private static final int[] QUEUE = {-150, -8, 9, 14};
    /** How many visits are booked for today's clinic and for each of the days after it. */
    private static final int[] BOOKED = {8, 7, 6, 4, 3, 2};

    private final DemoStore store;
    private final DemoPatients patients;
    private final DemoOrders orders;
    private final BillingService billing;
    private final FollowUpService followUps;
    private final BodyMapper mapper;
    private final ObjectMapper json;
    private final EntityManager em;

    void plan(DemoRun run, JsonNode file) {
        for (JsonNode p : file.get("regulars"))
            for (JsonNode own : p.get("visits")) {
                DemoVisit v = DemoVisit.of(file.get("templates").get(own.get("t").asText()), own);
                v.patient = DemoPatients.key(p);
                v.at = own.get("day").asInt() == 0 ? aroundNow(run, QUEUE[own.get("slot").asInt() - 1]) : clinicTime(run, own.get("day").asInt());
                v.bookedAt = v.at.minusDays(own.get("day").asInt() == 0 ? 2 : 1);
                plan(run, v, p);
            }
        walkIns(run, file);
        for (JsonNode r : file.get("admissionRequests")) {
            DemoVisit v = DemoVisit.of(file.get("templates").get(r.get("t").asText()), r);
            v.patient = DemoPatients.key(r.get("p"));
            v.type = r.path("type").asText(v.type);
            int minutes = -r.get("minutesAgo").asInt();
            v.at = v.emergency() ? minutesFromNow(run, minutes) : aroundNow(run, minutes);
            v.bookedAt = v.at.minusDays(1);
            v.reviewDays = null;
            v.diagnosis = r.path("dx").asText(v.diagnosis);
            v.icd = r.path("icd").asText(v.icd);
            v.reason = r.path("reason").asText(v.reason);
            v.admissionReason = r.get("admissionReason").asText();
            plan(run, v, r.get("p"));
        }
    }

    /** Everybody else in the waiting room: generated people with common complaints. */
    private void walkIns(DemoRun run, JsonNode file) {
        List<String> templates = new ArrayList<>();
        file.get("templates").fieldNames().forEachRemaining(templates::add);
        templates.removeAll(List.of("ckd", "angina", "anc"));
        int total = file.get("walkins").asInt();
        Set<String> used = new HashSet<>();
        for (int i = 0; i < total; i++) {
            int n = i;
            boolean today = i < TODAY.length;
            walkIn(run, file, templates.get(i % templates.size()), used, v -> {
                v.at = today ? aroundNow(run, TODAY[n]) : clinicTime(run, 1 + (n - TODAY.length) * 30 / (total - TODAY.length));
                v.bookedAt = today && TODAY[n] > 0 ? run.now.minusMinutes(200) : v.at.minusMinutes(run.between(30, 2000));
                v.noShow = n == 9 || n == 23;
                v.cancelled = n == 15;
            });
        }
        // The booking list of today and the next clinic days. What is still to come stays booked.
        templates.removeIf(key -> "EMERGENCY".equals(file.get("templates").get(key).path("type").asText()));
        for (int d = 0, n = 0; d < BOOKED.length; d++) {
            LocalDate day = run.now.toLocalDate().plusDays(d);
            if (day.getDayOfWeek() == DayOfWeek.SUNDAY) continue;
            for (int k = 0; k < BOOKED[d]; k++) {
                LocalDateTime at = day.atTime(9, 30).plusMinutes(k * 55L + run.between(0, 5) * 5L);
                walkIn(run, file, templates.get(n++ * 5 % templates.size()), used, v -> {
                    v.at = at;
                    v.bookedAt = run.now.toLocalDate().minusDays(run.between(1, 4)).atTime(run.between(9, 17), run.between(0, 59));
                    v.doctor = run.oneOf(team(run, v.dept));
                });
            }
        }
    }

    private void walkIn(DemoRun run, JsonNode file, String key, Set<String> used, Consumer<DemoVisit> details) {
        JsonNode template = file.get("templates").get(key);
        boolean child = template.path("child").asBoolean();
        ObjectNode p = person(run, file.get("walkinNames"), child, WOMEN_ONLY.contains(key), Set.of("cataract", "kneeoa").contains(key), used);
        DemoVisit v = DemoVisit.of(template, p);
        v.patient = DemoPatients.key(p);
        details.accept(v);
        v.systolic = run.between(108, 136);
        v.diastolic = run.between(68, 86);
        v.pulse = run.between(68, 92);
        v.weight = child ? p.get("age").asInt() * 2 + 9.0 : run.between(48, 84);
        v.pain = run.between(0, 4);
        if (key.contains("fever")) v.temperature = 38.0 + run.between(0, 12) / 10.0;
        if (v.reviewDays != null) v.whenSeen = id -> planReview(run, v);
        plan(run, v, p);
    }

    /** Most patients whose review date has passed did well and told the hospital so on the phone. */
    private void planReview(DemoRun run, DemoVisit v) {
        LocalDateTime due = v.at.toLocalDate().plusDays(v.reviewDays).atTime(11, run.between(0, 55));
        if (run.chance(25)) return;
        run.at(due, DemoRun.NURSE, v.patient + ": review call", () -> {
            Long id = openReview(run, v);
            if (id == null) return;
            followUps.contact(id, Row.body("channel", "CALL", "result", "REACHED", "condition", "BETTER", "medicationAdherence", "TAKING", "notes", "Doing well, no complaints"));
            followUps.finish(id, true, Row.body("outcome", "Recovered. Reviewed by phone, no visit needed."));
        });
    }

    private Long openReview(DemoRun run, DemoVisit v) {
        List<Long> open = em.createQuery("SELECT f.id FROM FollowUp f WHERE f.patient.id = :p AND f.department.id = :d AND f.source = 'OPD' "
                        + "AND f.status NOT IN ('COMPLETED', 'CLOSED') ORDER BY f.id DESC", Long.class)
                .setParameter("p", run.id("patient", v.patient)).setParameter("d", run.id("dept", v.dept)).getResultList();
        return open.isEmpty() ? null : open.get(0);
    }

    private ObjectNode person(DemoRun run, JsonNode names, boolean child, boolean woman, boolean old, Set<String> used) {
        ObjectNode p = json.createObjectNode();
        boolean female = woman || run.chance(50);
        String first, last;
        do {
            JsonNode pool = names.get(female ? (child ? "girls" : "female") : child ? "boys" : "male");
            first = pool.get(run.random.nextInt(pool.size())).asText();
            last = names.get("last").get(run.random.nextInt(names.get("last").size())).asText();
        } while (!used.add(first + " " + last));
        p.put("title", child ? (female ? "Ms" : "Master") : female ? "Mrs" : "Mr").put("first", first).put("last", last)
                .put("gender", female ? "FEMALE" : "MALE").put("age", child ? run.between(1, 10) : old ? run.between(56, 74) : run.between(21, 58))
                .put("blood", run.oneOf("O+", "B+", "A+", "AB+", "O-")).put("marital", child ? "SINGLE" : "MARRIED")
                .put("address", run.between(1, 180) + ", " + run.oneOf("Rajajinagar", "Hebbal", "Banashankari", "Marathahalli", "Whitefield", "Kengeri"))
                .put("city", "Bengaluru").put("state", "Karnataka");
        p.putArray("contact").add(run.oneOf("Suma ", "Raghav ", "Lata ", "Vijay ") + last).add(child ? "Parent" : "Spouse");
        return p;
    }

    private static LocalDateTime minutesFromNow(DemoRun run, int minutes) {
        LocalDateTime t = run.now.plusMinutes(minutes);
        return t.minusMinutes(t.getMinute() % 5).withSecond(0).withNano(0);
    }

    /** Like minutesFromNow, but nobody comes when the OPD is closed: such a visit is moved to the clinic hours before or after. Only the queue of this moment stays. */
    private static LocalDateTime aroundNow(DemoRun run, int minutes) {
        LocalDateTime t = minutesFromNow(run, minutes);
        LocalDate day = t.toLocalDate();
        boolean early = t.getHour() < 9, night = early || t.getHour() >= 20;
        if (Math.abs(minutes) < 20 || !night && (day.equals(run.now.toLocalDate()) || day.equals(clinicDay(day, 1)))) return t;
        return minutes > 0 ? clinicDay(early ? day : day.plusDays(1), 1).atTime(9, 0).plusMinutes(minutes / 10 * 5)
                : clinicDay(early ? day.minusDays(1) : day, -1).atTime(20, 0).plusMinutes(minutes);
    }

    /** The OPD is closed on Sundays: the day itself, or the one after or before it. */
    private static LocalDate clinicDay(LocalDate day, int step) { return day.getDayOfWeek() == DayOfWeek.SUNDAY ? day.plusDays(step) : day; }

    /** A slot between 09:30 and 16:45. */
    private static LocalDateTime clinicTime(DemoRun run, int daysAgo) { return clinicTime(run, clinicDay(run.now.toLocalDate().minusDays(daysAgo), -1)); }

    static LocalDateTime clinicTime(DemoRun run, LocalDate day) {
        return day.atTime(9, 30).plusMinutes(run.next("slot-" + day) * 25L % 435);
    }

    // ── One visit ─────────────────────────────────────────────────────────────

    /** @param person who to register if the hospital does not know the patient yet; may be null for known patients */
    void plan(DemoRun run, DemoVisit v, JsonNode person) {
        if (v.emergency()) v.bookedAt = v.at.minusMinutes(25);
        run.at(v.bookedAt, DemoRun.RECEPTION, v.patient + ": book visit", () -> {
            if (person != null) patients.register(run, person, null);
            Long id = book(run, v);
            v.whenBooked.accept(id);
            if (v.cancelled) { run.at(v.at.minusHours(3), DemoRun.RECEPTION, v.patient + ": cancel visit", () -> appointment(id).setStatus(Appointment.Status.CANCELLED)); return; }
            if (v.noShow) { run.at(v.at.plusHours(2), DemoRun.RECEPTION, v.patient + ": no show", () -> appointment(id).setStatus(Appointment.Status.NO_SHOW)); return; }
            run.at(v.at.minusMinutes(20), DemoRun.RECEPTION, v.patient + ": check in", () -> checkIn(run, id));
            run.at(v.at.minusMinutes(10), DemoRun.NURSE, v.patient + ": triage", () -> triage(run, v, id));
            run.at(v.at, doctorLogin(run, v), v.patient + ": call in", () -> appointment(id).setStatus(Appointment.Status.IN_PROGRESS));
            run.at(v.at.plusMinutes(14), doctorLogin(run, v), v.patient + ": consultation", () -> consult(run, v, id));
        });
    }

    private static String doctorLogin(DemoRun run, DemoVisit v) {
        String login = DemoRun.login(doctor(run, v));
        return run.knows("user", login) ? login : run.admin;
    }

    /** The first doctor of the department, or the one the visit asks for. */
    private static String doctor(DemoRun run, DemoVisit v) {
        if (v.doctor == null) v.doctor = team(run, v.dept)[0];
        return v.doctor;
    }

    private static String[] team(DemoRun run, String dept) {
        List<String> names = new ArrayList<>();
        for (JsonNode d : run.masters.get("doctors")) if (d.get(0).asText().equals(dept)) names.add(d.get(2).asText());
        return names.toArray(String[]::new);
    }

    private Appointment appointment(Long id) { return store.find(Appointment.class, id); }

    private Long book(DemoRun run, DemoVisit v) {
        return store.save(new Appointment(), "appointmentNumber", run.compactNumber("APT", HisClock.today()), "patient", store.ref(Patient.class, run.id("patient", v.patient)),
                "doctor", store.ref(Doctor.class, run.id("doctor", doctor(run, v))), "department", store.ref(Department.class, run.id("dept", v.dept)),
                "appointmentDate", v.at.toLocalDate(), "appointmentTime", v.at.toLocalTime(), "visitType", v.type, "reasonForVisit", v.reason,
                "priority", v.emergency() ? "EMERGENCY" : "HIGH".equals(v.risk) ? "URGENT" : "NORMAL", "status", Appointment.Status.BOOKED).getId();
    }

    private void checkIn(DemoRun run, Long id) {
        Appointment a = appointment(id);
        a.setStatus(Appointment.Status.CHECKED_IN);
        a.setArrivalTime(HisClock.now().toLocalTime().withSecond(0).withNano(0));
        a.setTokenNumber(String.format("%03d", run.next("token-" + a.getAppointmentDate())));
    }

    private void triage(DemoRun run, DemoVisit v, Long id) {
        Appointment a = appointment(id);
        Patient p = a.getPatient();
        boolean child = p.getDateOfBirth().isAfter(HisClock.today().minusYears(14));
        int age = HisClock.today().getYear() - p.getDateOfBirth().getYear();
        double height = child ? 75 + age * 6 : "FEMALE".equals(p.getGender()) ? 150 + p.getId() % 14 : 163 + p.getId() % 16;
        double weight = v.weight != null ? v.weight : 64;
        List<String> allergies = em.createQuery("SELECT x.allergen FROM PatientAllergy x WHERE x.patient.id = :p", String.class).setParameter("p", p.getId()).getResultList();
        store.save(new Vitals(), "patient", p, "appointment", a, "recordedAt", HisClock.now(), "height", new BigDecimal(height), "weight", BigDecimal.valueOf(weight),
                "bmi", BigDecimal.valueOf(weight * 10000 / (height * height)).setScale(1, RoundingMode.HALF_UP), "temperature", BigDecimal.valueOf(v.temperature),
                "pulseRate", v.pulse, "respirationRate", child ? 24 : 16, "bloodPressure", v.systolic + "/" + v.diastolic, "spo2", run.between(97, 99), "painScore", v.pain,
                "bloodSugar", v.sugar == null ? null : BigDecimal.valueOf(v.sugar), "chiefComplaint", v.reason, "riskAssessment", v.risk,
                "allergies", allergies.isEmpty() ? "None known" : String.join(", ", allergies), "smokingStatus", child ? null : "Never", "alcoholUse", child ? null : "None");
    }

    /** How a medicine of this form is taken: tablets by mouth, creams on the skin, drops where the reason says. */
    private static String route(DemoRun.Drug drug, String reason) {
        return switch (String.valueOf(drug.form())) {
            case "Inhaler" -> "Inhalation";
            case "Cream", "Ointment", "Gel", "Lotion" -> "On the skin";
            case "Drops" -> reason.startsWith("Ear") ? "Ear" : drug.name().endsWith("Eye") ? "Eye" : "Nose";
            default -> "Oral";
        };
    }

    private void consult(DemoRun run, DemoVisit v, Long appointmentId) {
        Appointment a = appointment(appointmentId);
        Long patientId = a.getPatient().getId(), doctorId = a.getDoctor().getId();
        boolean admit = v.admissionReason != null;
        a.setStatus(Appointment.Status.COMPLETED);
        a.setOutcome(v.reviewDays != null ? Appointment.Outcome.FOLLOW_UP : admit ? null : Appointment.Outcome.DISCHARGED_WELL);

        List<Map<String, Object>> rows = new ArrayList<>();
        List<DemoOrders.Item> items = new ArrayList<>();
        for (Row rx : v.prescription) {
            DemoRun.Drug drug = run.drugs.get(rx.text(0));
            if (drug == null) throw new IllegalStateException("Unknown medicine: " + rx.text(0));
            int quantity = DemoOrders.units(run, rx.text(0), PER_DAY.getOrDefault(rx.text(1), 1) * DAYS.getOrDefault(rx.text(2), 10));
            rows.add(Row.body("drugName", drug.name(), "strength", drug.strength(), "quantity", String.valueOf(quantity),
                    "directions", rx.text(1) + " | " + rx.text(2), "indication", rx.text(3), "medicineId", drug.id()));
            items.add(new DemoOrders.Item(rx.text(0), null, rx.text(1), route(drug, rx.text(3)), rx.text(2), rx.text(3), quantity));
        }
        Consultation c = store.save(new Consultation(), "patient", a.getPatient(), "doctor", a.getDoctor(), "appointment", a, "consultedAt", v.at,
                "subjective", v.subjective, "objective", v.objective, "assessment", v.assessment, "plan", v.plan, "icd10Code", v.icd, "diagnosisDescription", v.diagnosis,
                "treatmentPlan", v.plan, "prescription", rows.isEmpty() ? null : mapper.toJson(rows), "advice", v.advice,
                "followUpDate", v.reviewDays == null ? null : v.at.toLocalDate().plusDays(v.reviewDays), "status", Consultation.Status.COMPLETED,
                "outcome", v.reviewDays != null ? "FOLLOW_UP" : admit ? null : "DISCHARGED_WELL");
        for (Row lab : v.labs) orders.lab(run, patientId, doctorId, lab.text(0), lab.text(1), null, null, "ROUTINE");
        for (Row scan : v.scans) orders.scan(run, patientId, doctorId, scan.text(0), scan.text(1), scan.text(2), v.reason, "ROUTINE");
        orders.prescribe(run, patientId, doctorId, "CONSULT-" + c.getId(), "OPD Prescription — " + v.diagnosis, items, 22);
        run.at(HisClock.now().plusMinutes(35), run.chance(70) ? DemoRun.CASHIER : "cashier2", v.patient + ": pay visit", () -> pay(run, appointmentId));

        if (admit) requestAdmission(run, v, a);
        // The patient came back: the review asked for at the last visit is done
        Long review = openReview(run, v);
        if (review != null) {
            followUps.book(review, appointmentId);
            followUps.finish(review, true, Row.body("outcome", v.assessment));
        }
        followUps.sync();
        v.whenSeen.accept(appointmentId);
    }

    private void requestAdmission(DemoRun run, DemoVisit v, Appointment a) {
        store.save(new Admission(), "admissionNumber", run.number("IP", HisClock.today(), 4), "patient", a.getPatient(), "doctor", a.getDoctor(), "department", a.getDepartment(),
                "admissionDate", HisClock.now(), "admissionReason", v.admissionReason, "admissionType", "Transfer from OPD", "payer", "Cash",
                "appointmentId", a.getId(), "status", Admission.Status.PENDING);
    }

    private void pay(DemoRun run, Long appointmentId) {
        Bill bill = billing.openForAppointment(appointmentId);
        String mode = run.oneOf("UPI", "UPI", "CASH", "CARD");
        if (bill.getPatientBalance().signum() > 0)
            billing.collect(bill.getId(), Row.body("amount", bill.getPatientBalance(), "mode", mode, "reference", "CASH".equals(mode) ? null : run.transactionNumber()));
    }
}
