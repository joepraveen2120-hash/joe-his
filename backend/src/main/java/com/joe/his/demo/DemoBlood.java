package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.bloodbank.BloodDonation;
import com.joe.his.entity.bloodbank.BloodDonor;
import com.joe.his.entity.bloodbank.BloodMatch;
import com.joe.his.entity.bloodbank.BloodRequest;
import com.joe.his.entity.bloodbank.BloodUnit;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import com.joe.his.repository.bloodbank.*;
import com.joe.his.service.billing.BillingService;
import com.joe.his.service.bloodbank.*;
import com.joe.his.util.HisClock;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;

/** Six weeks of the blood bank: donors, their bags, and the transfusions of the inpatients and of patients who come for one day. */
@Component
@RequiredArgsConstructor
class DemoBlood {

    private static final String LAB = DemoRun.LAB, PATHOLOGIST = "Das", LAB_SECOND = "Shanthi Rao";
    private static final List<String> PORTERS = List.of("Sunitha Raj", "Anjali Das", "Latha Kumari", "Blessy Mathew");

    /** Where a request stands on its way. */
    private static final class Way {
        Long request, patient;
        JsonNode c;
        String component, group, doctor, about;
        int units;
        boolean urgent;
        List<Long> matches = new ArrayList<>();
    }

    private final DemoStore store;
    private final DemoPeople people;
    private final BloodDonorService donorService;
    private final BloodStockService stock;
    private final BloodRequestService requests;
    private final BloodDonorRepository donors;
    private final BloodUnitRepository units;
    private final BloodRequestRepository requestRepo;
    private final BloodMatchRepository matches;
    private final EntityManager em;

    boolean isEmpty() { return donors.count() == 0 && units.count() == 0 && requestRepo.count() == 0; }

    void plan(DemoRun run, JsonNode file, JsonNode names) {
        LocalDate today = run.now.toLocalDate();
        Set<String> used = new HashSet<>(people.names());
        for (JsonNode day : file.get("donations")) {
            LocalTime start = LocalTime.parse(day.path("time").asText("09:30"));
            for (int i = 0; i < day.get("groups").size(); i++) {
                boolean female = run.chance(22), platelets = i < day.path("platelets").asInt(0);
                JsonNode who = people.invent(run, names, used, female, run.between(20, 55));
                Map<String, Object> check = Row.body("weight", female ? run.between(56, 70) : run.between(58, 88), "haemoglobin", (female ? run.between(126, 139) : run.between(136, 164)) / 10.0, "systolic", run.between(108, 134), "diastolic", run.between(68, 84),
                        "pulse", run.between(64, 88), "temperature", run.between(364, 369) / 10.0, "asked", true, "answers", List.of(), "kind", run.chance(20) ? "REPLACEMENT" : "VOLUNTARY");
                donate(run, person(run, who, day.get("groups").get(i).asText(), day.path("place").asText(null)), check, today.minusDays(day.get("day").asInt()).atTime(start).plusMinutes(i * 14L), day.path("until").asText("RELEASED"),
                        platelets ? List.of("RED_CELLS", "PLASMA", "PLATELETS") : List.of("RED_CELLS", "PLASMA"), null, null);
            }
        }
        for (JsonNode s : file.get("special")) {
            String[] pressure = s.get("bp").asText().split("/");
            List<String> answers = new ArrayList<>();
            s.path("answers").forEach(a -> answers.add(a.asText()));
            LocalDateTime at = today.minusDays(s.get("day").asInt()).atTime(12, 20);
            // Somebody sits in the chair right now, at whatever hour the data is made
            donate(run, person(run, s, s.get("group").asText(), null), Row.body("weight", s.get("weight").asInt(), "haemoglobin", s.get("hb").asDouble(), "systolic", Integer.valueOf(pressure[0]), "diastolic", Integer.valueOf(pressure[1]), "pulse", 76, "temperature", 36.7, "asked", true, "answers", answers, "kind", "VOLUNTARY"),
                    "CHECKED".equals(s.path("until").asText()) ? run.now.minusMinutes(6) : at, s.path("until").asText("RELEASED"), List.of("RED_CELLS", "PLASMA"), s.path("positive").asText(null), s.path("reject").asText(null));
        }
        for (JsonNode r : file.get("ready"))
            run.at(today.minusDays(38).atTime(14, 5), LAB, "donor in reserve", () -> donorService.save(null, person(run, r, r.get("group").asText(), r.path("note").asText(null))));
        // What has expired is thrown away on the next morning. The units of yesterday still lie there.
        for (int d = 41; d > 0; d--) run.at(today.minusDays(d).atTime(8, 10), LAB, "expired units", () -> { if (HisClock.today().isBefore(today)) stock.discardExpired(); });
        for (JsonNode c : file.get("requests")) request(run, c, file.get("daycare"));
        atOnce(run, file.get("atOnce"));
    }

    // ── Donors ────────────────────────────────────────────────────────────────

    private Map<String, Object> person(DemoRun run, JsonNode who, String group, String note) {
        return Row.body("firstName", who.get("first").asText(), "lastName", who.get("last").asText(), "gender", who.get("gender").asText(), "dateOfBirth", DemoPeople.born(run, who).toString(), "phone", DemoPeople.phone(run),
                "address", who.path("area").asText(null), "bloodGroup", group, "note", note, "sure", true);
    }

    private void donate(DemoRun run, Map<String, Object> person, Map<String, Object> check, LocalDateTime at, String until, List<String> parts, String positive, String reject) {
        String about = person.get("firstName") + " " + person.get("lastName") + ": ", group = (String) person.get("bloodGroup");
        run.at(at.minusMinutes(12), LAB, about + "donor", () -> {
            Long donor = donorService.save(null, person).getId();
            run.at(at.minusMinutes(5), LAB, about + "check", () -> {
                BloodDonation x = donorService.check(donor, check);
                Long id = x.getId();
                if (x.getStatus() != BloodDonation.Status.CHECKED || "CHECKED".equals(until)) return;
                run.at(at.plusMinutes(4), LAB, about + "bag", () -> donorService.take(id, Row.body("consent", true, "volume", 450, "components", parts, "storedIn", "Quarantine fridge")));
                if ("TAKEN".equals(until)) return;
                if (reject != null) { run.at(at.plusMinutes(50), LAB, about + "bag thrown away", () -> donorService.reject(id, reject)); return; }
                LocalDateTime tested = at.toLocalDate().plusDays(1).atTime(9, 40).plusMinutes(run.between(0, 40));
                run.at(tested, LAB, about + "tests", () -> donorService.test(id, Row.body("cellGroup", group, "serumGroup", group, "antibodies", "NEGATIVE", "hiv", "NEGATIVE", "hepatitisB", "hepatitisB".equals(positive) ? "POSITIVE" : "NEGATIVE",
                        "hepatitisC", "NEGATIVE", "syphilis", "NEGATIVE", "malaria", "NEGATIVE")));
                if (positive != null || "TESTED".equals(until)) return;
                run.at(tested.plusMinutes(35), run.doctorLogin(PATHOLOGIST), about + "release", () -> {
                    donorService.release(id, true);
                    for (BloodUnit u : units.findByDonationIdOrderByIdAsc(id))
                        u.setStoredIn(switch (u.getComponent()) { case "PLASMA", "CRYO" -> "Freezer 1"; case "PLATELETS" -> "Shaker"; default -> "Fridge " + u.getBloodGroup().substring(0, u.getBloodGroup().length() - 1); });
                });
            });
        });
    }

    // ── Requests ──────────────────────────────────────────────────────────────

    private void request(DemoRun run, JsonNode c, JsonNode daycare) {
        String name = c.get("who").asText();
        Way w = new Way();
        w.c = c;
        w.component = c.get("component").asText();
        w.units = c.get("units").asInt();
        w.urgent = "URGENT".equals(c.path("urgency").asText());
        w.about = name + ", " + w.component.toLowerCase(Locale.ROOT) + ": ";
        if (c.has("daysAgo")) {
            LocalDateTime at = run.now.toLocalDate().minusDays(c.get("daysAgo").asInt()).atTime(LocalTime.parse(c.get("time").asText()));
            run.at(at, LAB, w.about + "request", () -> {
                Patient p = people.find(name);
                if (p == null) p = people.register(run, name, daycare.get(name));
                ask(run, w, p, c.get("doctor").asText(), "Day care");
            });
            return;
        }
        if (c.has("ago") && c.has("doctor")) {       // somebody in the emergency department
            run.at(run.now.minusMinutes(c.get("ago").asInt()), run.doctorLogin(c.get("doctor").asText()), w.about + "request", () -> {
                Patient p = people.find(name);
                if (p != null) ask(run, w, p, c.get("doctor").asText(), null);
            });
            return;
        }
        Admission a = stay(name);
        if (a == null) return;
        LocalDateTime at = c.has("ago") ? run.now.minusMinutes(c.get("ago").asInt()) : c.has("after") ? a.getAdmissionDate().plusMinutes(c.get("after").asInt())
                : a.getAdmissionDate().toLocalDate().plusDays(c.get("day").asInt()).atTime(LocalTime.parse(c.get("time").asText()));
        if (at.isBefore(a.getAdmissionDate())) return;
        String doctor = a.getDoctor().getLastName();
        run.at(at, run.doctorLogin(doctor), w.about + "request", () -> ask(run, w, a.getPatient(), doctor, c.path("place").asText(null)));
    }

    /** Somebody who lies in a ward with a bill that is still open. */
    private Admission stay(String name) {
        return em.createQuery("SELECT a FROM Admission a WHERE CONCAT(a.patient.firstName, ' ', a.patient.lastName) = :name AND a.status = 'ADMITTED' AND a.dischargeDate IS NULL "
                        + "AND NOT EXISTS (SELECT 1 FROM Bill b WHERE b.admission = a AND b.stage = :closed) ORDER BY a.id DESC", Admission.class)
                .setParameter("name", name).setParameter("closed", BillingService.FINALIZED).setMaxResults(1).getResultStream().findFirst().orElse(null);
    }

    private void ask(DemoRun run, Way w, Patient p, String doctor, String place) {
        JsonNode c = w.c;
        LocalDateTime at = HisClock.now();
        w.patient = p.getId();
        w.group = p.getBloodGroup() == null ? "O+" : p.getBloodGroup();
        w.doctor = doctor;
        String until = c.path("until").asText("");
        // Long ago there may not have been enough blood for it: then this patient got it from somewhere else
        if (until.isEmpty() && available(w.component, w.group) < w.units) return;
        w.request = requests.request(Row.body("patientId", w.patient, "component", w.component, "units", w.units, "urgency", w.urgent ? "URGENT" : "ROUTINE", "neededAt", at.plusHours(c.path("needed").asInt(w.urgent ? 1 : 4)).withNano(0).toString(),
                "indication", c.get("why").asText(), "haemoglobin", c.has("hb") ? c.get("hb").asDouble() : null, "platelets", c.has("platelets") ? c.get("platelets").asInt() : null, "earlier", c.path("earlier").asText(null), "special", c.path("special").asText(null),
                "consentBy", c.path("consent").asText("Patient"), "place", place, "doctorId", run.knows("doctor", doctor) ? run.id("doctor", doctor) : store.newest(Doctor.class), "sure", true)).getId();
        if ("REQUEST".equals(until)) return;
        int sample = w.urgent ? 12 : 24, group = w.urgent ? 26 : 55, match = w.urgent ? 42 : 86;
        run.at(at.plusMinutes(sample), LAB, w.about + "sample", () -> requests.sample(w.request, Row.body("labelChecked", true, "takenBy", run.nurse(at), "takenAt", at.plusMinutes(sample - 7L).withNano(0).toString())));
        if ("SAMPLE".equals(until)) return;
        run.at(at.plusMinutes(group), LAB, w.about + "group", () -> requests.group(w.request, Row.body("cellGroup", w.group, "serumGroup", w.group, "antibodies", c.has("antibodies") ? "POSITIVE" : "NEGATIVE", "antibodyNote", c.path("antibodies").asText(null), "sure", true)));
        if ("GROUP".equals(until)) return;
        run.at(at.plusMinutes(match), LAB, w.about + "cross-match", () -> {
            boolean cells = !w.component.startsWith("PLA");
            if (c.has("refused")) {
                BloodUnit wrong = pick(w.component, w.group, 1);
                if (wrong != null) requests.match(w.request, Row.body("unitId", wrong.getId(), "result", "INCOMPATIBLE", "note", "Clumps with the antiglobulin test"));
            }
            for (int i = 0; i < w.units; i++) {
                BloodUnit u = pick(w.component, w.group, 0);
                if (u != null) requests.match(w.request, Row.body("unitId", u.getId(), "result", cells ? "COMPATIBLE" : "NOT_NEEDED"));
            }
            matches.findByRequestIdInOrderByIdAsc(List.of(w.request)).stream().filter(m -> m.getStatus() == BloodMatch.Status.RESERVED).forEach(m -> w.matches.add(m.getId()));
        });
        if (c.path("give").asInt(w.units) > 0) run.at(at.plusMinutes(match + (w.urgent ? 8 : 60)), LAB, w.about + "first unit", () -> give(run, w, 1));
    }

    private long available(String component, String group) {
        return units.findByStatusInOrderByExpiresAtAscIdAsc(Set.of(BloodUnit.Status.AVAILABLE)).stream().filter(u -> usable(u, component, group)).count();
    }

    private static boolean usable(BloodUnit u, String component, String group) {
        return component.equals(u.getComponent()) && u.getExpiresAt().isAfter(HisClock.now()) && BloodGroups.fits(BloodRules.Component.of(component), u.getBloodGroup(), group);
    }

    /** The same group first, O- only when there is nothing else, and what ends first. */
    private BloodUnit pick(String component, String group, int skip) {
        return units.findByStatusInOrderByExpiresAtAscIdAsc(Set.of(BloodUnit.Status.AVAILABLE)).stream().filter(u -> usable(u, component, group))
                .sorted(Comparator.comparingInt((BloodUnit u) -> group.equals(u.getBloodGroup()) ? 0 : "O-".equals(u.getBloodGroup()) ? 2 : 1)).skip(skip).findFirst().orElse(null);
    }

    // ── Transfusion ───────────────────────────────────────────────────────────

    /** One unit after the other: out of the fridge, to the bed, and the next one when it is finished. */
    private void give(DemoRun run, Way w, int n) {
        if (n > w.matches.size()) { closed(run, w, HisClock.now().plusMinutes(30)); return; }
        Long match = w.matches.get(n - 1);
        LocalDateTime out = HisClock.now(), start = out.plusMinutes(11);
        requests.issue(w.request, Row.body("matchIds", List.of(match), "checkedBy", LAB_SECOND, "collectedBy", PORTERS.get(n % PORTERS.size())));
        String nurse = DemoRun.nurseLogin(out);
        JsonNode back = w.c.path("back"), reaction = w.c.path("reaction");
        if (back.path("unit").asInt() == n) {
            LocalDateTime at = out.plusMinutes(back.get("after").asInt());
            run.at(at, LAB, w.about + "unit back", () -> requests.giveBack(w.request, match, Row.body("reason", back.get("reason").asText(), "untouched", back.get("untouched").asBoolean())));
            next(run, w, n, at.plusMinutes(10));
            return;
        }
        run.at(start, nurse, w.about + "start", () -> requests.start(w.request, match, checked(run, match, 0)));
        if (reaction.path("unit").asInt() == n) {
            LocalDateTime at = start.plusMinutes(reaction.get("after").asInt());
            run.at(start.plusMinutes(12), nurse, w.about + "reading", () -> requests.reading(w.request, match, signs(run, 0)));
            run.at(at, nurse, w.about + "reaction", () -> requests.react(w.request, match, Row.body("reaction", reaction.get("kind").asText(), "reactionNote", reaction.get("note").asText(), "reactionTreatment", reaction.get("treatment").asText(), "volumeGiven", reaction.get("volume").asInt())));
            run.at(at.toLocalDate().plusDays(1).atTime(11, 15), run.doctorLogin(PATHOLOGIST), w.about + "finding", () -> requests.finding(w.request, match, reaction.get("finding").asText()));
            if (w.c.has("close")) closed(run, w, at.plusMinutes(35)); else next(run, w, n, at.plusMinutes(60));
            return;
        }
        boolean cells = "RED_CELLS".equals(w.component) || "WHOLE_BLOOD".equals(w.component);
        for (int minute : cells ? new int[] {15, 45, 90} : new int[] {12}) run.at(start.plusMinutes(minute), nurse, w.about + "reading", () -> requests.reading(w.request, match, signs(run, minute)));
        LocalDateTime end = start.plusMinutes(cells ? run.between(118, 146) : run.between(24, 34));
        run.at(end, nurse, w.about + "end", () -> requests.finish(w.request, match, Row.body()));
        next(run, w, n, end.plusMinutes(12));
    }

    private void next(DemoRun run, Way w, int n, LocalDateTime at) {
        if (n < w.c.path("give").asInt(w.units)) run.at(at, LAB, w.about + "next unit", () -> give(run, w, n + 1));
        else closed(run, w, at.plusMinutes(20));
    }

    private void closed(DemoRun run, Way w, LocalDateTime at) {
        if (w.c.has("close")) run.at(at, run.doctorLogin(w.doctor), w.about + "close", () -> { if (store.find(BloodRequest.class, w.request).getStatus() == BloodRequest.Status.OPEN) requests.close(w.request, w.c.get("close").asText()); });
        if (w.c.has("daysAgo")) run.at(at.plusMinutes(15), DemoRun.CASHIER, w.about + "pays", () -> people.pay(run, w.patient));
    }

    private Map<String, Object> checked(DemoRun run, Long match, int minute) {
        Map<String, Object> body = signs(run, minute);
        body.putAll(Row.body("unitNumber", store.find(BloodMatch.class, match).getUnit().getUnitNumber(), "identityChecked", true, "secondCheck", run.nurse(HisClock.now()).equals("Mary George") ? "Sunitha Raj" : run.nurse(HisClock.now()), "sure", true));
        return body;
    }

    private static Map<String, Object> signs(DemoRun run, int minute) {
        return Row.body("temperature", run.between(366, 370) / 10.0, "pulse", run.between(76, 90) - minute / 20, "systolic", run.between(108, 124) + minute / 15, "diastolic", run.between(66, 78), "respiratoryRate", run.between(16, 19), "spo2", run.between(96, 99));
    }

    // ── Before the group is known ─────────────────────────────────────────────

    /** The unknown man in the resuscitation room bleeds: O- goes out at once, the tests follow. */
    private void atOnce(DemoRun run, JsonNode c) {
        LocalDateTime at = run.now.minusMinutes(c.get("ago").asInt());
        String doctor = run.doctorLogin("Jacob"), nurse = DemoRun.nurseLogin(at), about = "Unknown man, red cells: ";
        run.at(at, doctor, about + "request", () -> {
            Patient p = em.createQuery("SELECT v.patient FROM EmergencyVisit v WHERE v.unknownPerson = true AND v.status = 'OPEN' ORDER BY v.id DESC", Patient.class).setMaxResults(1).getResultStream().findFirst().orElse(null);
            if (p == null) return;
            Long id = requests.request(Row.body("patientId", p.getId(), "component", "RED_CELLS", "units", c.get("units").asInt(), "urgency", "EMERGENCY", "indication", c.get("why").asText(), "earlier", "Not known", "doctorId", run.knows("doctor", "Jacob") ? run.id("doctor", "Jacob") : null)).getId();
            run.at(at.plusMinutes(9), LAB, about + "at once", () -> {
                List<Long> bags = units.findByStatusInOrderByExpiresAtAscIdAsc(Set.of(BloodUnit.Status.AVAILABLE)).stream().filter(u -> "RED_CELLS".equals(u.getComponent()) && "O-".equals(u.getBloodGroup()) && u.getExpiresAt().isAfter(HisClock.now())).limit(2).map(BloodUnit::getId).toList();
                if (bags.isEmpty()) return;
                requests.issueUnmatched(id, Row.body("unitIds", bags, "signedBy", c.get("signedBy").asText(), "checkedBy", LAB_SECOND, "collectedBy", "Anjali Das"));
                Long first = matches.findByRequestIdInOrderByIdAsc(List.of(id)).get(0).getId();
                run.at(at.plusMinutes(14), nurse, about + "start", () -> requests.start(id, first, hurt(first, 124, 92, 56, 35.9)));
                run.at(at.plusMinutes(27), nurse, about + "reading", () -> requests.reading(id, first, hurt(first, 112, 104, 62, 36.1)));
            });
            run.at(at.plusMinutes(12), LAB, about + "sample", () -> requests.sample(id, Row.body("labelChecked", true, "takenBy", "Anjali Das", "takenAt", at.plusMinutes(3).withNano(0).toString())));
            run.at(at.plusMinutes(27), LAB, about + "group", () -> requests.group(id, Row.body("cellGroup", c.get("group").asText(), "serumGroup", c.get("group").asText(), "antibodies", "NEGATIVE", "sure", true)));
            run.at(at.plusMinutes(33), LAB, about + "cross-match", () -> {
                BloodUnit u = pick("RED_CELLS", c.get("group").asText(), 0);
                if (u != null) requests.match(id, Row.body("unitId", u.getId(), "result", "COMPATIBLE"));
            });
        });
    }

    private Map<String, Object> hurt(Long match, int pulse, int systolic, int diastolic, double temperature) {
        return Row.body("unitNumber", store.find(BloodMatch.class, match).getUnit().getUnitNumber(), "identityChecked", true, "secondCheck", "Joseph Kurien", "sure", true, "pulse", pulse, "systolic", systolic, "diastolic", diastolic, "temperature", temperature, "respiratoryRate", 24, "spo2", 97);
    }
}
