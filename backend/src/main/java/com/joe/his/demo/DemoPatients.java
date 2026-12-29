package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.joe.his.entity.master.Payer;
import com.joe.his.entity.patient.Patient;
import com.joe.his.service.EmrService;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** Registers a patient together with the known problems and allergies. */
@Component
@RequiredArgsConstructor
class DemoPatients {

    private final DemoStore store;
    private final EmrService emr;

    static String key(JsonNode p) { return p.get("first").asText() + " " + p.get("last").asText(); }

    /** Runs inside an event. A patient who is already registered is left as he or she is. */
    void register(DemoRun run, JsonNode p, JsonNode insurance) {
        String key = key(p);
        if (run.knows("patient", key)) return;
        LocalDate today = HisClock.today();
        int n = run.next("phone");
        LocalDate born = p.has("ageDays") ? run.now.toLocalDate().minusDays(p.get("ageDays").asInt())
                : run.now.toLocalDate().minusYears(p.get("age").asInt()).minusDays(run.between(3, 330));
        String payer = p.path("payer").asText(null);
        Patient patient = store.save(new Patient(), "mrn", run.compactNumber("MRN", today), "title", p.get("title").asText(),
                "firstName", p.get("first").asText(), "lastName", p.get("last").asText(), "gender", p.get("gender").asText(), "dateOfBirth", born,
                "bloodGroup", p.path("blood").asText(null), "maritalStatus", p.path("marital").asText(null), "nationality", "Indian",
                "phone", String.format("90000%05d", n), "addressLine1", p.path("address").asText(null), "city", p.path("city").asText(null),
                "state", p.path("state").asText(null), "country", "India", "emergencyContactName", p.path("contact").path(0).asText(null),
                "emergencyContactRelationship", p.path("contact").path(1).asText(null),
                "emergencyContactPhone", p.has("contact") ? String.format("90000%05d", 50000 + n) : null,
                "insurancePayer", payer == null ? null : store.ref(Payer.class, run.id("payer", payer)),
                "insurancePolicyNumber", insurance == null ? null : insurance.path("policy").asText(null),
                "insuranceMemberId", insurance == null ? null : insurance.path("member").asText(null),
                "insuranceValidityDate", payer == null ? null : run.now.toLocalDate().plusDays(run.between(60, 300)), "status", "ACTIVE");
        run.remember("patient", key, patient.getId());

        for (Row a : Row.list(p.path("allergies")))
            emr.addAllergy(patient.getId(), Row.body("allergen", a.text(0), "type", a.text(1), "reaction", a.text(2), "severity", a.text(3)));
        for (Row problem : Row.list(p.path("problems"))) {
            LocalDate since = run.now.toLocalDate().minusDays(problem.whole(3));
            LocalDateTime known = since.isAfter(today) ? since.atTime(12, 0) : HisClock.now().plusMinutes(5);
            run.at(known, DemoRun.NURSE, key + ": problem list", () -> emr.addProblem(run.id("patient", key),
                    Row.body("problem", problem.text(0), "icd10Code", problem.text(1), "specialty", problem.text(2), "onsetDate", since.toString())));
        }
    }
}
