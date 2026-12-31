package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.discharge.DischargeCase;
import com.joe.his.entity.discharge.DischargeClearance;
import com.joe.his.entity.followup.FollowUp;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.mrd.MedicalRecordFile;
import com.joe.his.entity.mrd.MrdChecklistItem;
import com.joe.his.repository.mrd.MrdChecklistItemRepository;
import com.joe.his.service.DischargeService;
import com.joe.his.service.FollowUpService;
import com.joe.his.service.MrdService;
import com.joe.his.service.billing.BillingService;
import com.joe.his.service.lab.LabCatalogue;
import com.joe.his.util.Dates;
import com.joe.his.util.HisClock;
import com.joe.his.util.Money;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.DoubleFunction;
import java.util.function.Function;

/** The way out of the hospital, and afterwards the claim, the medical record and the follow-up. */
@Component
@RequiredArgsConstructor
class DemoDeparture {

    private static final Map<String, String> CLEARED_BY = Map.of("NURSING", DemoRun.NURSE, "DIETARY", DemoRun.NURSE, "PHARMACY", DemoRun.PHARMACY, "LAB", DemoRun.LAB,
            "RADIOLOGY", DemoRun.RADIOLOGY, "INSURANCE", DemoRun.INSURANCE, "BILLING", DemoRun.CASHIER);
    private static final Map<String, String> REMARKS = Map.of("NURSING", "IV line removed, belongings checked", "DIETARY", "Diet sheet given", "PHARMACY", "Unused medicines returned",
            "LAB", "All reports handed over", "RADIOLOGY", "Films and reports handed over", "INSURANCE", "Final approval letter filed", "BILLING", "Account settled", "OT", "Operative note filed");

    private final DemoStore store;
    private final DemoInsurance insurance;
    private final DemoOutpatients outpatients;
    private final DischargeService discharges;
    private final BillingService billing;
    private final LabCatalogue catalogue;
    private final MrdService mrd;
    private final MrdChecklistItemRepository checklist;
    private final FollowUpService followUps;

    void plan(DemoRun run, DemoStay s) {
        if (!s.past) {
            if (s.c.has("dis")) goingHomeToday(run, s);
            return;
        }
        if ("ABSCONDED".equals(s.dischargeType())) walkOut(run, s); else leave(run, s);
        insurance.claim(run, s);
        record(run, s);
        followUp(run, s);
    }

    // ── Discharge steps ───────────────────────────────────────────────────────

    private static void at(DemoRun run, DemoStay s, LocalDateTime when, String user, String about, Runnable action) {
        run.at(when, user, s.name + ": discharge " + about, action);
    }

    private Long caseOf(DemoStay s) { return store.idBy(DischargeCase.class, "admission.id", s.admissionId); }

    private Bill bill(DemoStay s) { return store.find(Bill.class, store.bill(s)); }

    private void order(DemoStay s) {
        discharges.start(s.admissionId, Row.body("dischargeType", s.dischargeType(), "reason", s.dis("reason").asText(null),
                "plannedAt", s.out == null ? null : s.out.withMinute(0).toString()));
    }

    private void leave(DemoRun run, DemoStay s) {
        boolean died = "EXPIRED".equals(s.dischargeType()), referred = "TRANSFERRED".equals(s.dischargeType());
        long minutes = Duration.between(s.in, s.out).toMinutes();
        // After a death in the ICU the discharge has started by itself
        LocalDateTime start = died ? s.out.minusHours(4).plusMinutes(5) : s.out.minusMinutes(Math.min(300, minutes * 2 / 5));
        long span = Duration.between(start, s.out).toMinutes();
        DoubleFunction<LocalDateTime> step = part -> start.plusMinutes(Math.round(span * part));
        if (!died) at(run, s, start, s.doctorLogin(), "order", () -> order(s));
        at(run, s, step.apply(0.10), s.doctorLogin(), "summary", () -> {
            discharges.saveSummary(caseOf(s), summary(run, s));
            discharges.approveSummary(caseOf(s));
        });
        if (died || referred) at(run, s, step.apply(0.18), s.doctorLogin(), "details", () -> details(s));
        clear(run, s, step.apply(0.40), "PHARMACY");
        clear(run, s, step.apply(0.42), "LAB");
        clear(run, s, step.apply(0.44), "RADIOLOGY");
        clear(run, s, step.apply(0.46), "NURSING");
        if (!died) clear(run, s, step.apply(0.48), "DIETARY");
        if (s.c.has("ot")) clear(run, s, step.apply(0.50), "OT");
        at(run, s, step.apply(0.54), DemoRun.CASHIER, "final bill", () -> billing.finalizeBill(store.bill(s)));
        if (s.insured()) {
            insurance.finalApproval(run, s, step.apply(0.60), step.apply(0.76));
            clear(run, s, step.apply(0.79), "INSURANCE");
        }
        int due = s.c.path("due").asInt(0);
        at(run, s, step.apply(0.83), DemoRun.CASHIER, "payment", () -> settle(run, s, due));
        if (due == 0) clear(run, s, step.apply(0.86), "BILLING");
        else at(run, s, step.apply(0.86), run.admin, "release with dues", () -> discharges.clear(caseOf(s), "BILLING", Row.body("override", true,
                "remarks", referred ? "Emergency transfer. The family will pay the balance within 15 days." : "Balance of " + Money.rupees(BigDecimal.valueOf(due)) + " to be paid within 30 days, undertaking signed.")));
        if (!died) at(run, s, step.apply(0.90), DemoRun.NURSE, "counselling", () -> counsel(s));
        at(run, s, step.apply(0.95), DemoRun.RECEPTION, "gate pass", () -> discharges.issueGatePass(caseOf(s), Row.body("escortName", referred ? "Ambulance doctor" : relative(s, 0))));
        at(run, s, s.out, DemoRun.NURSE, "exit", () -> discharges.exit(caseOf(s)));
        cleanBed(run, s);
    }

    private void walkOut(DemoRun run, DemoStay s) {
        at(run, s, s.out.minusMinutes(20), s.doctorLogin(), "order", () -> order(s));
        at(run, s, s.out.minusMinutes(8), s.doctorLogin(), "summary", () -> {
            discharges.saveSummary(caseOf(s), summary(run, s));
            discharges.approveSummary(caseOf(s));
        });
        at(run, s, s.out, DemoRun.NURSE, "exit", () -> discharges.exit(caseOf(s)));
        cleanBed(run, s);
    }

    private void cleanBed(DemoRun run, DemoStay s) {
        if (!s.c.path("bedCleaning").asBoolean())
            at(run, s, s.out.plusMinutes(75), DemoRun.NURSE, "bed cleaned", () -> discharges.bedCleaned(caseOf(s)));
    }

    /** Patients whose discharge is under way right now, stopped at the step the demo file names. */
    private void goingHomeToday(DemoRun run, DemoStay s) {
        LocalDateTime start = run.now.minusHours(s.dis("hoursAgo").asInt());
        String stop = s.dis("stop").asText();
        at(run, s, start, s.doctorLogin(), "order", () -> order(s));
        at(run, s, start.plusMinutes(40), s.doctorLogin(), "summary", () -> discharges.saveSummary(caseOf(s), summary(run, s)));
        if ("SUMMARY".equals(stop)) return;
        at(run, s, start.plusMinutes(55), s.doctorLogin(), "approve summary", () -> discharges.approveSummary(caseOf(s)));
        List<String> departments = new ArrayList<>(List.of("PHARMACY", "NURSING", "LAB", "RADIOLOGY", "DIETARY"));
        if (s.c.has("ot")) departments.add("OT");
        for (int i = 0; i < departments.size(); i++) clear(run, s, start.plusMinutes(75 + i * 11L), departments.get(i));
        if (!"INSURANCE".equals(stop)) return;
        at(run, s, start.plusMinutes(150), DemoRun.CASHIER, "final bill", () -> billing.finalizeBill(store.bill(s)));
        insurance.finalApproval(run, s, start.plusMinutes(180), null);
    }

    /** A department signs when nothing is pending there. Otherwise it looks again a little later. */
    private void clear(DemoRun run, DemoStay s, LocalDateTime when, String department) {
        at(run, s, when, CLEARED_BY.getOrDefault(department, s.doctorLogin()), "clear " + department, () -> {
            boolean ready = ((List<?>) discharges.view(caseOf(s)).get("clearances")).stream().map(row -> (Map<?, ?>) row)
                    .anyMatch(row -> ((DischargeClearance) row.get("clearance")).getDepartment().equals(department) && ((List<?>) row.get("pending")).isEmpty());
            if (ready) discharges.clear(caseOf(s), department, Row.body("remarks", REMARKS.get(department)));
            else clear(run, s, HisClock.now().plusMinutes(15), department);
        });
    }

    private void settle(DemoRun run, DemoStay s, int due) {
        Bill b = bill(s);
        BigDecimal pays = b.getPatientBalance().subtract(BigDecimal.valueOf(due));
        String mode = run.oneOf("UPI", "CARD", "CASH");
        if (pays.signum() > 0)
            billing.collect(b.getId(), Row.body("amount", pays, "mode", mode, "reference", "CASH".equals(mode) ? null : run.transactionNumber(), "remarks", "Final settlement"));
        else if (b.getPatientBalance().signum() < 0)
            billing.refund(b.getId(), Row.body("amount", b.getPatientBalance().negate(), "mode", "NEFT", "reference", run.transactionNumber(), "remarks", "Advance left after the final bill"));
    }

    private static String relative(DemoStay s, int part) { return s.c.get("p").path("contact").path(part).asText(null); }

    private Map<String, Object> summary(DemoRun run, DemoStay s) {
        JsonNode c = s.c;
        LocalDate leaving = (s.out != null ? s.out : HisClock.now()).toLocalDate();
        boolean died = "EXPIRED".equals(s.dischargeType());
        List<String> findings = new ArrayList<>();
        Function<LabOrder, String> written = catalogue.written();
        for (Row lab : Row.list(c.path("labs"))) {
            if (lab.text(2) == null) continue;
            LabOrder result = new LabOrder();
            result.setTestName(lab.text(1));
            result.setResult(lab.text(2));
            result.setUnit(run.masters.get("labTests").get(lab.text(1)).get(2).asText());
            findings.add(lab.text(1) + ": " + written.apply(result));
        }
        for (Row scan : Row.list(c.path("scans"))) if (scan.text(3) != null) findings.add(scan.text(1) + ": " + scan.text(3));
        return Row.body("conditionAtDischarge", s.dis("condition").asText("IMPROVED"), "chiefPresentingComplaints", c.get("reason").asText(), "finalDiagnosis", c.get("dx").asText(),
                "icd10Code", c.get("icd").asText(), "hospitalCourse", s.dis("course").asText(), "significantFindings", String.join("\n", findings),
                "proceduresPerformed", c.has("ot") ? c.get("ot").get("procedure").asText() + " on " + Dates.day(s.on(c.get("ot").get("at").asText()).toLocalDate()) : "None",
                "medicationsOnDischarge", s.dis("home").asText(null), "followUpInstructions", s.dis("advice").asText(null),
                "followUpDate", s.dis("followUp").isInt() ? leaving.plusDays(s.dis("followUp").asInt()).toString() : null,
                "dietaryAdvice", died ? null : s.dis("diet").asText(c.get("diet").asText() + " diet"),
                "activityRestrictions", died ? null : s.dis("activity").asText("Rest for a few days, then normal activity"), "returnToHospitalWarnings", s.dis("warnings").asText(null));
    }

    private void details(DemoStay s) {
        boolean legal = s.c.path("mlc").asBoolean();
        discharges.saveDetails(caseOf(s), "TRANSFERRED".equals(s.dischargeType())
                ? Row.body("referredTo", s.dis("referredTo").asText(), "transportMode", s.dis("transport").asText(), "medicoLegal", legal)
                : Row.body("deathAt", s.chartEnd.toString(), "causeOfDeath", s.dis("cause").asText(), "deathCertificateNumber", s.dis("certificate").asText(),
                        "bodyHandedTo", relative(s, 0), "bodyHandedRelation", relative(s, 1), "medicoLegal", legal));
    }

    private void counsel(DemoStay s) {
        boolean againstAdvice = "AGAINST_MEDICAL_ADVICE".equals(s.dischargeType());
        discharges.counsel(caseOf(s), Row.body("medicinesExplained", true, "dietExplained", true, "followUpExplained", true, "warningSignsExplained", true, "documentsHandedOver", true,
                "counselledPerson", relative(s, 0), "counselledRelation", relative(s, 1), "counsellingRemarks", againstAdvice ? "Risks of leaving early explained twice" : "Understood, questions answered",
                "lamaFormSigned", againstAdvice ? true : null, "lamaWitness", againstAdvice ? s.dis("witness").asText() : null));
    }

    // ── Medical records ───────────────────────────────────────────────────────

    private void record(DemoRun run, DemoStay s) {
        JsonNode m = s.c.path("mrd");
        String stop = m.path("stop").asText("ARCHIVED"), missing = m.path("missing").asText(null);
        LocalDate left = s.out.toLocalDate();
        int n = run.next("record");
        String who = s.name + ": record ";
        if ("AWAITED".equals(stop)) return;
        run.at(left.plusDays(1).atTime(15, n % 50), DemoRun.MRD, who + "received", () -> mrd.receive(file(s), Row.body("handedOverBy", "Nurse " + run.nurse(HisClock.now()),
                "pageCount", 24 + 11 * s.c.get("stay").asInt() + (s.c.has("ot") ? 14 : 0) + (s.c.has("icu") ? 40 : 0), "medicoLegal", s.c.path("mlc").asBoolean())));
        if (!"RECEIVED".equals(stop) || missing != null)
            run.at(left.plusDays(2).atTime(11, n % 50), DemoRun.MRD, who + "checked", () -> {
                for (MrdChecklistItem i : checklist.findByFileIdOrderByIdAsc(file(s)))
                    if (i.getDocument().equals(missing)) mrd.updateDocument(file(s), i.getId(), Row.body("status", "MISSING", "remarks", "Not in the paper file, asked " + i.getResponsible()));
                    else if ("MISSING".equals(i.getStatus())) mrd.updateDocument(file(s), i.getId(), Row.body("status", "PRESENT", "remarks", "Seen in the paper file"));
            });
        if ("RECEIVED".equals(stop)) return;
        run.at(left.plusDays(3).atTime(12, n % 50), DemoRun.MRD, who + "coded", () -> {
            for (Row code : Row.list(m.path("codes"))) mrd.addCode(file(s), Row.body("kind", code.text(0), "code", code.text(1), "description", code.text(2)));
            mrd.finishCoding(file(s));
        });
        if ("CODED".equals(stop)) return;
        run.at(left.plusDays(5).atTime(16, n % 50), DemoRun.MRD, who + "audited", () -> mrd.audit(file(s), Row.body("auditScore", run.between(86, 99), "auditRemarks", "Complete and legible")));
        if ("AUDITED".equals(stop)) return;
        run.at(left.plusDays(8).atTime(10, n % 50), DemoRun.MRD, who + "archived", () -> mrd.archive(file(s), Row.body("rack", "R" + (1 + n / 12), "shelf", String.valueOf(1 + n / 4 % 3),
                "box", "B" + String.format("%03d", n), "scanned", true)));
        if (m.has("issued"))
            run.at(run.now.toLocalDate().minusDays(m.get("issued").get(3).asInt()).atTime(11, 25), DemoRun.MRD, who + "issued", () -> mrd.issue(file(s), Row.body(
                    "issuedTo", m.get("issued").get(0).asText(), "department", m.get("issued").get(1).asText(), "purpose", m.get("issued").get(2).asText(),
                    "dueBack", HisClock.today().plusDays(7).toString())));
    }

    private Long file(DemoStay s) { return store.idBy(MedicalRecordFile.class, "admission.id", s.admissionId); }

    // ── Follow-up ─────────────────────────────────────────────────────────────

    private void followUp(DemoRun run, DemoStay s) {
        LocalDate left = s.out.toLocalDate(), due = left.plusDays(s.dis("followUp").asInt());
        String note = s.c.path("fuNote").asText(null);
        Map<String, Object> well = Row.body("result", "REACHED", "condition", "BETTER", "medicationAdherence", "TAKING", "notes", "Recovering well, no complaints"),
                worse = Row.body("result", "REACHED", "condition", "WORSE", "medicationAdherence", "PARTLY", "symptoms", note, "escalated", true, "notes", "Asked to come at once, doctor informed"),
                noAnswer = Row.body("result", "NO_ANSWER", "notes", "Rang out, will try again");
        switch (s.c.path("fu").asText("")) {
            case "DONE" -> {
                call(run, s, left.plusDays(2), well);
                visit(run, s, due, false, true);
            }
            case "VISITED" -> visit(run, s, due, false, false);
            case "BOOKED" -> {
                call(run, s, left.plusDays(2), well);
                visit(run, s, due, false, false);
            }
            case "NO_SHOW" -> {
                visit(run, s, due, true, false);
                call(run, s, due.plusDays(2), noAnswer);
                close(run, s, due.plusDays(9), "Did not come to the review and does not answer the phone");
            }
            case "PHONE" -> {
                call(run, s, due, well);
                run.at(due.atTime(11, 40), DemoRun.NURSE, s.name + ": follow-up done", () -> followUps.finish(review(s), true, Row.body("outcome", "Recovered. Reviewed by phone, no visit needed.")));
            }
            case "ESCALATED" -> {
                call(run, s, left.plusDays(3), worse);
                visit(run, s, left.plusDays(4), false, true);
            }
            case "WORSE" -> call(run, s, run.now.toLocalDate().minusDays(1), worse);
            case "NO_ANSWER" -> {
                call(run, s, due, noAnswer);
                call(run, s, due.plusDays(3), noAnswer);
            }
            case "UNREACHABLE" -> {
                call(run, s, left.plusDays(1), noAnswer);
                call(run, s, left.plusDays(2), Row.body("result", "WRONG_NUMBER", "notes", "Number no longer in use"));
                close(run, s, left.plusDays(5), "Cannot be reached. Brother informed about the need for treatment.");
            }
            case "CLOSED" -> close(run, s, left.plusDays(2), note);
            default -> { }
        }
    }

    private Long review(DemoStay s) { return store.idBy(FollowUp.class, "admission.id", s.admissionId); }

    private void call(DemoRun run, DemoStay s, LocalDate day, Map<String, Object> what) {
        run.at(day.atTime(11, 5 + Math.floorMod(s.name.hashCode(), 30)), DemoRun.NURSE, s.name + ": follow-up call", () -> {
            what.put("channel", "CALL");
            followUps.contact(review(s), what);
        });
    }

    private void close(DemoRun run, DemoStay s, LocalDate day, String reason) {
        run.at(day.atTime(16, 20), DemoRun.NURSE, s.name + ": follow-up closed", () -> followUps.finish(review(s), false, Row.body("reason", reason)));
    }

    /** The review visit in the OPD. @param finished whether the follow-up is closed after the visit */
    private void visit(DemoRun run, DemoStay s, LocalDate due, boolean noShow, boolean finished) {
        JsonNode c = s.c, vitals = c.get("vitals").get(1);
        LocalDate day = due.getDayOfWeek() == DayOfWeek.SUNDAY ? due.plusDays(1) : due;
        DemoVisit v = new DemoVisit();
        v.patient = s.name;
        v.dept = c.get("dept").asText();
        v.doctor = c.get("doctor").asText();
        v.type = "FOLLOW_UP";
        v.reason = "Review after discharge";
        v.diagnosis = c.get("dx").asText();
        v.icd = c.get("icd").asText();
        v.subjective = c.path("fuNote").asText("Feels well. Taking the medicines as advised.");
        v.objective = c.has("ot") ? "Wound clean and dry, no swelling. Vitals normal." : "Vitals normal, no new findings.";
        v.assessment = c.path("fuSeen").asText("Recovering as expected.");
        v.plan = "Continue the home medicines. Come again only if there is a problem.";
        v.advice = s.dis("advice").asText();
        v.systolic = vitals.get(0).asInt();
        v.diastolic = vitals.get(1).asInt();
        v.pulse = vitals.get(2).asInt();
        v.weight = c.get("weight").asDouble();
        v.at = DemoOutpatients.clinicTime(run, day);
        // Booked two days ahead, or soon after leaving when the visit is close or still to come
        v.bookedAt = v.at.isAfter(run.now) ? s.out.plusHours(20) : v.at.minusDays(2).isAfter(s.out) ? v.at.minusDays(2) : s.out.plusMinutes(30);
        v.noShow = noShow;
        v.whenBooked = id -> followUps.book(review(s), id);
        if (finished) v.whenSeen = id -> followUps.finish(review(s), true, Row.body("outcome", v.assessment));
        outpatients.plan(run, v, null);
    }
}
