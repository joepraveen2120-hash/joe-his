package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.emergency.EmergencyVisit;
import com.joe.his.entity.emergency.EmergencyVisit.Status;
import com.joe.his.entity.followup.FollowUp;
import com.joe.his.entity.ipd.DoctorRound;
import com.joe.his.entity.ipd.IpdEncounter;
import com.joe.his.entity.ipd.NursingAssessment;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.radiology.RadiologyProcedure;
import com.joe.his.repository.emergency.EmergencyVisitRepository;
import com.joe.his.service.ActivityService;
import com.joe.his.service.EmrService;
import com.joe.his.service.FollowUpService;
import com.joe.his.service.HospitalRules;
import com.joe.his.service.emergency.EmergencyService;
import com.joe.his.util.HisClock;
import com.joe.his.util.Numbers;
import com.joe.his.util.People;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.util.*;
import java.util.stream.Collectors;

/** Six weeks of the emergency department, everybody who is there at this moment, and how the inpatients of today came in. */
@Component
@RequiredArgsConstructor
class DemoEmergency {

    private static final int DAYS = 42;
    /** Minutes until a doctor comes, from and to, by level. */
    private static final int[][] WAITS = {{0, 0}, {0, 2}, {4, 13}, {12, 41}, {20, 75}, {35, 130}};
    /** How many of 100 patients come in each hour of the day. */
    private static final int[] HOURS = {3, 2, 2, 1, 1, 2, 3, 4, 5, 6, 7, 7, 6, 5, 4, 4, 5, 6, 7, 7, 6, 5, 4, 3};
    private static final List<String> DOCTORS_OF_CHILDREN = List.of("Nair");

    private final DemoStore store;
    private final DemoOrders orders;
    private final DemoPeople people;
    private final EmergencyService emergency;
    private final EmergencyVisitRepository visits;
    private final HospitalRules rules;
    private final EmrService emr;
    private final FollowUpService followUps;
    private final ActivityService activity;
    private final EntityManager em;
    private final ObjectMapper json;

    boolean isEmpty() { return visits.count() == 0; }

    void plan(DemoRun run, JsonNode file, JsonNode names) {
        inpatients(run, file.get("stays"));
        past(run, file.get("past"), names);
        for (JsonNode c : file.get("now")) {
            LocalDateTime at = run.now.minusMinutes(c.get("ago").asInt());
            run.at(at, DemoRun.RECEPTION, name(c.path("who")) + ": arrival", () -> treat(run, c, arrive(run, c, c.get("who")), at, at, c.path("seen").asInt(-1), c.path("place").asText(null)));
        }
    }

    private static String name(JsonNode who) { return who.path("first").asText("Unknown") + " " + who.path("last").asText("person"); }

    // ── How the inpatients came ───────────────────────────────────────────────

    /** Their stay is there already, so the visit is written around it. */
    private void inpatients(DemoRun run, JsonNode special) {
        for (Admission a : em.createQuery("SELECT a FROM Admission a WHERE a.status = 'ADMITTED' AND a.dischargeDate IS NULL AND EXISTS (SELECT 1 FROM NursePatientReception r WHERE r.admission = a AND r.sourceLocation = 'Emergency') ORDER BY a.admissionDate", Admission.class).getResultList()) {
            Long stay = a.getId();
            String name = People.name(a.getPatient());
            ObjectNode c = described(a, special.path(name));
            LocalDateTime in = a.getAdmissionDate(), at = in.minusMinutes(c.get("before").asInt());
            int level = c.get("level").asInt();
            run.at(at, DemoRun.RECEPTION, name + ": arrival before the stay", () -> {
                EmergencyVisit v = store.save(new EmergencyVisit(), "visitNumber", Numbers.temporary(), "patient", store.ref(Patient.class, a.getPatient().getId()), "arrivedAt", at, "complaint", c.get("complaint").asText(),
                        "arrivalMode", c.get("mode").asText(), "referredFrom", c.path("from").asText(null), "broughtBy", c.path("by").asText(null), "broughtByPhone", c.path("byPhone").asText(null), "medicoLegal", false, "unknownPerson", false, "status", Status.OPEN);
                v.setVisitNumber(Numbers.of("ER", v.getId()));
                activity.log(EmergencyService.LOG, v.getId(), "Arrived", v.getComplaint());
                treat(run, c, v.getId(), at, at, Math.min(run.between(WAITS[level][0], WAITS[level][1]), c.get("before").asInt() / 3), level == 1 ? "Resuscitation" : "Bay");
                run.at(in, DemoRun.RECEPTION, name + ": from the emergency department to the ward", () -> emergency.admitted(store.find(Admission.class, stay)));
            });
        }
    }

    private ObjectNode described(Admission a, JsonNode special) {
        ObjectNode c = json.createObjectNode();
        IpdEncounter encounter = newest(IpdEncounter.class, a.getId());
        NursingAssessment nurse = newest(NursingAssessment.class, a.getId());
        DoctorRound round = em.createQuery("SELECT r FROM DoctorRound r WHERE r.admission.id = :a ORDER BY r.roundAt, r.id", DoctorRound.class).setParameter("a", a.getId()).setMaxResults(1).getResultStream().findFirst().orElse(null);
        String condition = nurse == null ? "FAIR" : String.valueOf(nurse.getPatientCondition());
        boolean child = Period.between(a.getPatient().getDateOfBirth(), a.getAdmissionDate().toLocalDate()).getYears() < 14;
        c.put("complaint", a.getAdmissionReason() == null ? "Sent for admission" : a.getAdmissionReason()).put("before", 60 + a.getId().intValue() * 7 % 55).put("mode", "VEHICLE")
                .put("level", "CRITICAL".equals(condition) ? 1 : "SERIOUS".equals(condition) ? 2 : 3).put("doctor", child ? DOCTORS_OF_CHILDREN.get(0) : "Jacob")
                .put("history", a.getAdmissionReason()).put("dx", encounter != null && encounter.getAdmissionDiagnosis() != null ? encounter.getAdmissionDiagnosis() : a.getAdmissionReason())
                .put("plan", "Admission. " + (round != null && round.getPlan() != null ? round.getPlan() : "The ward doctor is told."));
        if (encounter != null) c.put("icd", encounter.getIcd10Code());
        if (round != null) c.put("exam", round.getClinicalFindings());
        if (nurse != null) {
            String[] pressure = String.valueOf(nurse.getBloodPressure()).split("/");
            c.put("by", nurse.getAttendantName() == null ? null : nurse.getAttendantName() + ", " + String.valueOf(nurse.getAttendantRelation()).toLowerCase(Locale.ROOT)).put("byPhone", nurse.getAttendantPhone());
            if (pressure.length == 2 && nurse.getTemperature() != null && nurse.getSpo2() != null)
                c.putArray("signs").add(String.join("|", "4", String.valueOf(nurse.getTemperature()), String.valueOf(nurse.getPulse() + 6), pressure[0], pressure[1], String.valueOf(nurse.getRespiratoryRate() + 1),
                        String.valueOf(Math.min(99, nurse.getSpo2().intValue())), c.get("level").asInt() == 1 ? "12" : "15", String.valueOf(Math.min(10, nurse.getPainScore() + 1)), "", String.valueOf(nurse.getWeight())));
        }
        special.properties().forEach(e -> c.set(e.getKey(), e.getValue()));
        return c;
    }

    private <T> T newest(Class<T> type, Long admissionId) {
        return em.createQuery("SELECT x FROM " + type.getSimpleName() + " x WHERE x.admission.id = :a ORDER BY x.id", type).setParameter("a", admissionId).setMaxResults(1).getResultStream().findFirst().orElse(null);
    }

    // ── The weeks before ──────────────────────────────────────────────────────

    private void past(DemoRun run, JsonNode templates, JsonNode names) {
        List<JsonNode> cases = new ArrayList<>();
        templates.forEach(t -> { for (int i = 0; i < t.get("times").asInt(); i++) cases.add(t); });
        Collections.shuffle(cases, run.random);
        Set<String> used = people.names();
        List<Patient> known = strangersToTheWards();
        LocalDateTime latest = run.now.minusHours(11);
        for (int i = 0; i < cases.size(); i++) {
            JsonNode c = cases.get(i);
            LocalDate day = run.now.toLocalDate().minusDays(1 + (long) i * DAYS / cases.size());
            LocalDateTime when = day.atTime(hour(run), run.between(0, 59)), at = when.isAfter(latest) ? when.minusDays(1) : when;
            boolean female = "FEMALE".equals(c.get("sex").asText()) || "ANY".equals(c.get("sex").asText()) && run.chance(46);
            int youngest = c.get("age").get(0).asInt(), oldest = c.get("age").get(1).asInt(), level = c.get("level").asInt(), seen = c.path("end").has("wait") ? -1 : run.between(WAITS[level][0], WAITS[level][1]);
            // Every fourth one was here before
            Patient before = run.chance(25) ? known.stream().filter(p -> suits(p, female, youngest, oldest, at)).findFirst().orElse(null) : null;
            known.remove(before);
            ObjectNode who = before != null ? json.createObjectNode().put("id", before.getId()).put("first", before.getFirstName()).put("last", before.getLastName()) : people.invent(run, names, used, female, run.between(youngest, oldest));
            run.at(at, DemoRun.RECEPTION, name(who) + ": arrival", () -> treat(run, c, arrive(run, c, who), at, at.plusMinutes(Math.max(seen, 0)), seen, c.path("place").asText(null)));
        }
    }

    private static int hour(DemoRun run) {
        int n = run.between(1, Arrays.stream(HOURS).sum()), h = 0;
        while ((n -= HOURS[h]) > 0) h++;
        return h;
    }

    /** People who were never admitted: their emergency visits cannot collide with a stay. */
    private List<Patient> strangersToTheWards() {
        return new ArrayList<>(em.createQuery("SELECT p FROM Patient p WHERE p.status = 'ACTIVE' AND p.createdDate IS NOT NULL AND NOT EXISTS (SELECT 1 FROM Admission a WHERE a.patient = p) ORDER BY p.id", Patient.class).getResultList());
    }

    private static boolean suits(Patient p, boolean female, int youngest, int oldest, LocalDateTime at) {
        int age = Period.between(p.getDateOfBirth(), at.toLocalDate()).getYears();
        return "FEMALE".equals(p.getGender()) == female && age >= youngest && age <= oldest && p.getMrn() != null && registered(p).isBefore(at.toLocalDate());
    }

    /** The day is part of the number: MRN20261204… */
    private static LocalDate registered(Patient p) {
        try {
            String digits = p.getMrn().replaceAll("\\D", "");
            return LocalDate.of(Integer.parseInt(digits.substring(0, 4)), Integer.parseInt(digits.substring(4, 6)), Integer.parseInt(digits.substring(6, 8)));
        } catch (RuntimeException e) {
            return LocalDate.MAX;
        }
    }

    // ── One visit ─────────────────────────────────────────────────────────────

    private Long arrive(DemoRun run, JsonNode c, JsonNode who) {
        Map<String, Object> body = Row.body("complaint", c.get("complaint").asText(), "arrivalMode", c.path("mode").asText("WALKED"), "since", c.path("since").asText(null), "sure", true, "broughtByPhone", c.path("byPhone").asText(null),
                "broughtBy", c.path("by").asText("WALKED".equals(c.path("mode").asText()) ? null : "POLICE".equals(c.path("mode").asText()) ? "Police patrol" : who.path("contact").asText(null)));
        if (who.has("id")) body.put("patientId", who.get("id").asLong());
        else body.putAll(Row.body("unknown", c.path("unknown").asBoolean() ? true : null, "firstName", who.path("first").asText(null), "lastName", who.path("last").asText(null), "gender", who.get("gender").asText(),
                "dateOfBirth", DemoPeople.born(run, who).toString(), "phone", c.path("unknown").asBoolean() ? null : DemoPeople.phone(run)));
        EmergencyVisit v = emergency.arrive(body);
        if (who.has("area")) people.complete(run, v.getPatient(), who);
        return v.getId();
    }

    /**
     * Everything from the triage to the end, each at its minute.
     * @param from the moment from which the minutes of the orders count
     * @param seen minutes after the arrival, below 0 when no doctor has come
     * @param where the name of a place, or the first word of several
     */
    private void treat(DemoRun run, JsonNode c, Long id, LocalDateTime at, LocalDateTime from, int seen, String where) {
        if (!c.has("level")) return;
        String about = "visit " + id, nurse = DemoRun.nurseLogin(at), doctor = c.path("doctor").asText("Jacob"), login = run.doctorLogin(doctor);
        Long doctorId = doctorId(run, doctor);
        List<Row> signs = Row.list(c.path("signs"));
        LocalDateTime triage = at.plusMinutes(Math.min(c.path("triage").asInt(run.between(2, 8)), Math.max(1, seen < 0 ? 9 : seen)));
        run.at(triage, nurse, about + ": triage", () -> {
            Map<String, Object> body = signs.isEmpty() ? Row.body() : measured(signs.get(0));
            body.putAll(Row.body("level", c.get("level").asInt(), "triageNote", c.path("triageNote").asText(null), "place", free(where)));
            emergency.triage(id, body);
        });
        for (Row s : signs.stream().skip(1).toList()) at(run, id, at.plusMinutes(s.whole(0)), nurse, about + ": vital signs", () -> emergency.observe(id, measured(s)));
        if (c.has("pathway")) {
            at(run, id, triage.plusMinutes(1), login, about + ": fast track", () -> emergency.startPathway(id, c.get("pathway").asText()));
            c.path("steps").properties().forEach(s -> {
                LocalDateTime done = at.plusMinutes(s.getValue().asInt()), written = done.isBefore(triage.plusMinutes(2)) ? triage.plusMinutes(2) : done;
                run.at(written, nurse, about + ": " + s.getKey(), () -> emergency.pathwayStep(id, Row.body("step", s.getKey(), "at", done.withNano(0).toString())));
            });
        }
        if (seen >= 0) {
            LocalDateTime first = at.plusMinutes(seen).isBefore(triage) ? triage : at.plusMinutes(seen);
            at(run, id, first, login, about + ": doctor", () -> emergency.takeOver(id, Row.body("doctorId", doctorId)));
            if (c.has("dx")) at(run, id, first.plusMinutes(c.get("level").asInt() == 1 ? 12 : 6), login, about + ": assessment", () -> emergency.assess(id, assessment(c)));
        }
        orders(run, c, id, at, from, nurse, login, doctorId, about);
        if (c.has("end")) end(run, c.get("end"), c, id, at, from, nurse, login, about);
    }

    /** Only while the visit is open. A patient may have left before the last thing that was planned. */
    private void at(DemoRun run, Long id, LocalDateTime when, String user, String about, Runnable action) {
        run.at(when, user, about, () -> { if (store.find(EmergencyVisit.class, id).getStatus() != Status.CLOSED) action.run(); });
    }

    private Long doctorId(DemoRun run, String name) { return run.knows("doctor", name) ? run.id("doctor", name) : store.newest(Doctor.class); }

    /** The first free place of this kind, or none: then the patient waits outside. */
    private String free(String where) {
        if (where == null) return null;
        Set<String> taken = visits.findByStatusInOrderByArrivedAtAscIdAsc(EnumSet.of(Status.OPEN, Status.BED)).stream().map(EmergencyVisit::getPlace).filter(Objects::nonNull).collect(Collectors.toSet());
        return rules.get().getEmergencyPlaces().stream().filter(p -> p.startsWith(where) && !taken.contains(p)).findFirst().orElse(null);
    }

    /** minute | temperature | pulse | upper pressure | lower pressure | breaths | oxygen | GCS | pain | sugar | weight | oxygen given | note */
    private static Map<String, Object> measured(Row s) {
        return Row.body("temperature", s.decimal(1), "pulse", s.number(2), "systolic", s.number(3), "diastolic", s.number(4), "respiratoryRate", s.number(5), "spo2", s.number(6), "gcs", s.number(7), "painScore", s.number(8),
                "bloodSugar", s.number(9), "weight", s.decimal(10), "oxygen", s.text(11), "note", s.text(12));
    }

    private static Map<String, Object> assessment(JsonNode c) {
        JsonNode abcde = c.path("abcde");
        return Row.body("history", c.path("history").asText(null), "background", c.path("background").asText(null), "airway", abcde.path(0).asText("Open"), "breathing", abcde.path(1).asText(null), "circulation", abcde.path(2).asText(null),
                "disability", abcde.path(3).asText(null), "exposure", abcde.path(4).asText(null), "examination", c.path("exam").asText(null), "diagnosis", c.get("dx").asText(), "icd10Code", c.path("icd").asText(null), "plan", c.path("plan").asText(null));
    }

    private void orders(DemoRun run, JsonNode c, Long id, LocalDateTime at, LocalDateTime from, String nurse, String login, Long doctorId, String about) {
        // kind | medicine or service | dose | way | quantity | ordered at | done at | effect
        for (Row t : Row.list(c.path("treat"))) {
            DemoRun.Drug drug = run.drugs.get(t.text(1));
            at(run, id, from.plusMinutes(t.whole(5)), login, about + ": " + t.text(1), () -> {
                emergency.order(id, Row.body("kind", t.text(0), "name", drug != null ? drug.name() : t.text(1), "medicineId", drug == null ? null : drug.id(), "dose", t.text(2), "route", t.text(3), "quantity", t.number(4)));
                Long order = em.createQuery("SELECT MAX(t.id) FROM EmergencyTreatment t WHERE t.visit.id = :v", Long.class).setParameter("v", id).getSingleResult();
                if (t.text(6) != null) at(run, id, from.plusMinutes(t.whole(6)), nurse, about + ": " + t.text(1) + " done", () -> emergency.carryOut(id, order, Row.body("result", t.text(7))));
            });
        }
        // test | minute | result | alarm
        for (Row l : Row.list(c.path("labs")))
            if (run.masters.get("labTests").has(l.text(0)))
                at(run, id, from.plusMinutes(l.whole(1)), login, about + ": " + l.text(0), () -> orders.lab(run, patient(id), doctorId, l.text(0), l.text(2), l.text(3), null, c.get("level").asInt() <= 2 ? "STAT" : "URGENT"));
        // procedure | minute | findings | impression
        for (Row s : Row.list(c.path("scans")))
            if (store.idBy(RadiologyProcedure.class, "procedureName", s.text(0)) != null)
                at(run, id, from.plusMinutes(s.whole(1)), login, about + ": " + s.text(0), () -> orders.scan(run, patient(id), doctorId, s.text(0), s.text(2), s.text(3), c.get("complaint").asText(), c.get("level").asInt() <= 2 ? "STAT" : "URGENT"));
        // kind | minute | text
        for (Row n : Row.list(c.path("notes")))
            at(run, id, from.plusMinutes(n.whole(1)), "NURSING".equals(n.text(0)) ? nurse : login, about + ": note", () -> emergency.note(id, Row.body("kind", n.text(0), "text", n.text(2))));
        if (c.has("allergy")) {
            Row a = Row.of(c.get("allergy").asText());
            at(run, id, from.plusMinutes(12), login, about + ": allergy", () -> emr.addAllergy(patient(id), Row.body("allergen", a.text(0), "type", a.text(1), "reaction", a.text(2), "severity", a.text(3))));
        }
        if (c.has("legal")) {
            JsonNode l = c.get("legal");
            at(run, id, from.plusMinutes(l.get("at").asInt()), login, about + ": medico-legal case", () -> emergency.legal(id, Row.body("medicoLegal", true, "legalKind", l.get("kind").asText(), "legalStory", l.path("story").asText(null),
                    "legalInjuries", l.path("injuries").asText(null), "legalEvidence", l.path("evidence").asText(null), "policeStation", l.get("station").asText(), "policeReference", l.path("reference").asText(null),
                    "policeTold", true, "policeToldAt", from.plusMinutes(l.get("toldAt").asInt()).withNano(0).toString())));
        }
    }

    private Long patient(Long id) { return store.find(EmergencyVisit.class, id).getPatient().getId(); }

    private void end(DemoRun run, JsonNode e, JsonNode c, Long id, LocalDateTime at, LocalDateTime from, String nurse, String login, String about) {
        String outcome = e.get("outcome").asText();
        LocalDateTime when = e.has("wait") ? at.plusMinutes(e.get("wait").asInt()) : from.plusMinutes(e.path("after").asInt(e.path("at").asInt()));
        if (e.path("ambulance").asBoolean())
            at(run, id, when.minusMinutes(2), login, about + ": ambulance", () -> emergency.order(id, Row.body("kind", "PROCEDURE", "name", "Ambulance Service", "done", true)));
        run.at(when, "LEFT".equals(outcome) ? nurse : login, about + ": end", () -> {
            List<Map<String, Object>> medicines = Row.list(e.path("rx")).stream().map(r -> medicine(run, r)).filter(Objects::nonNull).toList();
            emergency.end(id, Row.body("outcome", outcome, "diagnosis", e.path("dx").asText(null), "icd10Code", e.path("icd").asText(null), "conditionAtEnd", e.path("condition").asText(null), "summary", e.path("summary").asText(null),
                    "advice", e.path("advice").asText(null), "warningSigns", e.path("warning").asText(null), "reviewOn", e.has("reviewDays") ? HisClock.today().plusDays(e.get("reviewDays").asInt()).toString() : null, "reviewWith", e.path("reviewWith").asText(null),
                    "sentTo", e.path("sentTo").asText(null), "transport", e.path("transport").asText(null), "causeOfDeath", e.path("cause").asText(null), "doctorId", e.has("doctor") ? doctorId(run, e.get("doctor").asText()) : null,
                    "placeWanted", e.path("placeWanted").asText(null), "medicines", medicines, "sure", true));
            review(run, e, id, about);
            Long patientId = patient(id), prescription = store.find(EmergencyVisit.class, id).getPrescriptionId();
            if (prescription != null) run.at(when.plusMinutes(run.between(8, 20)), DemoRun.PHARMACY, about + ": medicines", () -> orders.dispense(run, prescription));
            if (!Set.of("LEFT", "BROUGHT_DEAD", "ADMITTED").contains(outcome)) run.at(when.plusMinutes(run.between(22, 34)), run.chance(60) ? DemoRun.CASHIER : "cashier2", about + ": pays", () -> people.pay(run, patientId));
        });
    }

    /** A nurse calls on the day of the review. Most patients are well by then, a few do not answer. */
    private void review(DemoRun run, JsonNode e, Long id, String about) {
        FollowUp f = em.createQuery("SELECT f FROM FollowUp f WHERE f.emergencyVisitId = :v", FollowUp.class).setParameter("v", id).getResultStream().findFirst().orElse(null);
        if (f == null) return;
        Long own = f.getId();
        int n = Math.floorMod(about.hashCode(), 50);
        boolean against = "HIGH".equals(f.getPriority()), answers = against || n % 8 != 0;
        LocalDateTime call = f.getDueDate().atTime(10, 5 + n);
        String later = e.path("later").asText("Feels well again.");
        calls(run, own, call, about, !answers ? Row.body("result", "NO_ANSWER") : Row.body("result", "REACHED", "condition", against ? "SAME" : "BETTER", "medicationAdherence", e.has("rx") ? "TAKING" : null, "notes", later));
        if (!answers) {
            calls(run, own, call.plusDays(2), about, Row.body("result", "NO_ANSWER"));
            whileOpen(run, own, call.plusDays(6), about, () -> followUps.finish(own, false, Row.body("reason", "Does not answer the phone")));
        } else whileOpen(run, own, call.plusMinutes(7), about, () -> followUps.finish(own, !against, Row.body("outcome", later + " Reviewed by phone.", "reason", later)));
    }

    private void calls(DemoRun run, Long followUp, LocalDateTime when, String about, Map<String, Object> contact) {
        contact.put("channel", "CALL");
        whileOpen(run, followUp, when, about, () -> followUps.contact(followUp, contact));
    }

    private void whileOpen(DemoRun run, Long followUp, LocalDateTime when, String about, Runnable action) {
        run.at(when, DemoRun.NURSE, about + ": review", () -> { if (!Set.of("COMPLETED", "CLOSED").contains(store.find(FollowUp.class, followUp).getStatus())) action.run(); });
    }

    /** code | how often | how long | what for */
    private static Map<String, Object> medicine(DemoRun run, Row r) {
        DemoRun.Drug drug = run.drugs.get(r.text(0));
        if (drug == null) return null;
        String often = r.text(1).toLowerCase(Locale.ROOT);
        int perDay = often.contains("twice") ? 2 : often.contains("three") ? 3 : often.contains("4 times") ? 4 : 1, days = Integer.parseInt(r.text(2).split(" ")[0]);
        return Row.body("drugName", drug.name(), "strength", drug.strength(), "quantity", String.valueOf(DemoOrders.units(run, r.text(0), perDay * days)), "directions", r.text(1) + " | " + r.text(2), "indication", r.text(3), "medicineId", drug.id());
    }
}
