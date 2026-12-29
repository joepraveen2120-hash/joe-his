package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.LocalDateTime;
import java.util.List;
import java.util.function.Consumer;

/** One outpatient visit, filled from a template and what is special about this patient. */
final class DemoVisit {
    String patient, dept, doctor, type = "OPD", reason, diagnosis, icd, risk = "LOW", subjective, objective, assessment, plan, advice, admissionReason;
    LocalDateTime at, bookedAt;
    Integer reviewDays;
    List<Row> prescription = List.of(), labs = List.of(), scans = List.of();
    int systolic = 122, diastolic = 78, pulse = 78, pain;
    Double weight, sugar;
    double temperature = 36.7;
    /** The patient did not come, or called off the visit. */
    boolean noShow, cancelled;
    /** Runs with the appointment id once the visit is booked. */
    Consumer<Long> whenBooked = id -> {};
    /** Runs with the appointment id once the consultation is finished. */
    Consumer<Long> whenSeen = id -> {};

    /** Emergencies come at any hour and are never booked ahead. */
    boolean emergency() { return "EMERGENCY".equals(type); }

    static DemoVisit of(JsonNode template, JsonNode own) {
        DemoVisit v = new DemoVisit();
        v.dept = template.get("dept").asText();
        v.type = template.path("type").asText("OPD");
        v.reason = template.get("reason").asText();
        v.diagnosis = template.get("dx").asText();
        v.icd = template.get("icd").asText();
        v.risk = template.get("risk").asText();
        v.reviewDays = template.path("review").isInt() ? template.get("review").asInt() : null;
        v.subjective = own.path("s").asText(template.get("s").asText());
        v.objective = own.path("o").asText(template.get("o").asText());
        v.assessment = own.path("a").asText(template.get("a").asText());
        v.plan = own.path("plan").asText(template.get("p").asText());
        v.advice = template.get("advice").asText();
        v.prescription = Row.list(template.path("rx"));
        v.labs = Row.list(own.has("labs") ? own.get("labs") : template.path("labs"));
        v.scans = own.path("noScan").asBoolean() ? List.of() : Row.list(own.has("scans") ? own.get("scans") : template.path("scans"));
        if (own.has("bp")) {
            v.systolic = own.get("bp").get(0).asInt();
            v.diastolic = own.get("bp").get(1).asInt();
        }
        v.pulse = own.path("pulse").asInt(v.pulse);
        v.weight = own.has("weight") ? own.get("weight").asDouble() : null;
        v.sugar = own.has("sugar") ? own.get("sugar").asDouble() : null;
        v.temperature = own.path("temp").asDouble(v.temperature);
        v.pain = own.path("pain").asInt(0);
        return v;
    }
}
