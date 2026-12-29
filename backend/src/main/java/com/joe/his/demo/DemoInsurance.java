package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.insurance.InsuranceCase;
import com.joe.his.entity.insurance.InsuranceDocument;
import com.joe.his.entity.insurance.InsurancePreAuth;
import com.joe.his.repository.insurance.InsuranceDocumentRepository;
import com.joe.his.service.InsuranceService;
import com.joe.his.util.HisClock;
import com.joe.his.util.Money;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;
import java.util.Set;

/** The insurance desk: policy check, approvals and queries during the stay, and the claim afterwards. */
@Component
@RequiredArgsConstructor
class DemoInsurance {

    private static final Map<String, String> PATIENT_IS_THE = Map.of("Child", "Parent", "Parent", "Child", "Spouse", "Spouse", "Sibling", "Sibling");
    /** What is still missing for a claim that is waiting for its papers. */
    private static final Set<String> LATE_PAPERS = Set.of("Investigation reports", "Pharmacy bills with prescriptions");

    private final DemoStore store;
    private final InsuranceService insurance;
    private final InsuranceDocumentRepository documents;

    // ── During the stay ───────────────────────────────────────────────────────

    void plan(DemoRun run, DemoStay s) {
        if (!s.insured()) return;
        JsonNode ins = s.c.get("ins");
        // Someone who came in only hours ago has a case at any time of the day, also when the desk would be closed
        LocalDateTime opened = s.c.has("hoursAgo") ? s.in.plusMinutes(60) : officeHours(s.in.plusMinutes(60)), sent = opened.plusMinutes(45);
        at(run, s, opened, "open case", () -> open(run, s, ins));
        at(run, s, opened.plusMinutes(20), "check policy", () -> {
            insurance.checkEligibility(s.insuranceId, Row.body("eligibilityStatus", "ELIGIBLE", "eligibilityReference", "ELG" + run.between(100000, 999999), "availableBalance", ins.get("balance").asInt(),
                    "eligibilityNotes", "Policy is active. Room rent up to " + Money.rupees(ins.get("room").decimalValue()) + " a day."));
            receive(s, "PREAUTH", Set.of());
        });
        boolean dayCare = s.past && s.c.get("stay").asInt() == 0;
        request(run, s, "INITIAL", sent, sent.plusMinutes(dayCare ? 60 : 170), ins.get("initial").get(0).asInt(), ins.get("initial").get(1));
        if (ins.has("enh")) {
            LocalDateTime t = day(s, ins.get("enh").get(0).asInt()).atTime(11, 0);
            request(run, s, "ENHANCEMENT", t, t.plusHours(6), ins.get("enh").get(1).asInt(), ins.get("enh").get(2));
        }
        if (ins.has("query"))
            at(run, s, day(s, ins.get("query").get(0).asInt()).atTime(13, 0), "query", () -> insurance.raiseQuery(s.insuranceId, Row.body(
                    "queryText", ins.get("query").get(1).asText(), "dueBy", HisClock.today().plusDays(2).atTime(17, 0).toString())));
    }

    private static void at(DemoRun run, DemoStay s, LocalDateTime when, String about, Runnable action) {
        run.at(when, DemoRun.INSURANCE, s.name + ": insurance " + about, action);
    }

    private static LocalDate day(DemoStay s, int day) { return s.in.toLocalDate().plusDays(day); }

    /** The desk is open from 8 to 20. */
    private static LocalDateTime officeHours(LocalDateTime t) {
        return t.getHour() < 8 ? t.toLocalDate().atTime(8, 10) : t.getHour() >= 20 ? t.toLocalDate().plusDays(1).atTime(8, 10) : t;
    }

    private void open(DemoRun run, DemoStay s, JsonNode ins) {
        JsonNode p = s.c.get("p"), contact = p.get("contact");
        // Children, and members with number 02, are covered through a relative
        boolean dependant = p.path("age").asInt(30) < 18 || ins.get("member").asText().endsWith("-02");
        String tpa = null;
        for (JsonNode payer : run.masters.get("payers")) if (payer.get("code").asText().equals(p.get("payer").asText())) tpa = payer.path("tpa").asText(null);
        s.insuranceId = insurance.open(s.admissionId, Row.body("planId", run.id("plan", p.get("plan").asText()), "tpaName", tpa, "policyNumber", ins.get("policy").asText(),
                "memberId", ins.get("member").asText(), "policyHolder", dependant ? contact.get(0).asText() : null,
                "relationToPatient", dependant ? PATIENT_IS_THE.get(contact.get(1).asText()) : "Self", "availableBalance", ins.get("balance").asInt(), "roomRentLimit", ins.get("room").asInt())).getId();
    }

    private void receive(DemoStay s, String stage, Set<String> except) {
        for (InsuranceDocument d : documents.findByInsuranceCaseIdOrderByIdAsc(s.insuranceId))
            if (d.getStage().equals(stage) && !except.contains(d.getName()) && (d.getMandatory() || s.c.path("ot").has("implants")))
                insurance.markDocument(d.getId(), Row.body("received", true));
    }

    // ── Approvals ─────────────────────────────────────────────────────────────

    /** @param approved the amount the insurer approves, or a JSON null while it has not answered */
    private void request(DemoRun run, DemoStay s, String type, LocalDateTime sent, LocalDateTime decided, int amount, JsonNode approved) {
        at(run, s, sent, type, () -> submit(s, type, BigDecimal.valueOf(amount)));
        if (!approved.isNull()) at(run, s, decided, type + " decision", () -> approve(run, s, approved.decimalValue()));
    }

    private void submit(DemoStay s, String type, BigDecimal amount) {
        JsonNode nights = s.c.path("stay");
        insurance.submitPreAuth(s.insuranceId, Row.body("type", type, "diagnosis", s.c.get("dx").asText(), "icd10Code", s.c.get("icd").asText(),
                "treatmentPlan", "FINAL".equals(type) ? "Treatment completed. Final bill and discharge summary attached." : Row.of(s.c.get("rounds").get(0).asText()).text(2),
                "treatingDoctor", store.doctorName(s.doctorId), "expectedStayDays", nights.isInt() ? Math.max(1, nights.asInt()) : 5, "requestedAmount", amount));
    }

    private void approve(DemoRun run, DemoStay s, BigDecimal amount) {
        InsurancePreAuth p = store.find(InsurancePreAuth.class, store.idBy(InsurancePreAuth.class, "insuranceCase.id", s.insuranceId));
        boolean less = amount.compareTo(p.getRequestedAmount()) < 0;
        insurance.decidePreAuth(p.getId(), Row.body("decision", "APPROVED", "approvedAmount", amount, "approvalReference", "AL" + run.between(1000000, 9999999),
                "decisionRemarks", less ? "Approved as per the agreed tariff. Items not covered by the policy are payable by the patient." : "Approved in full"));
    }

    /** The insurer's share of the finalized bill. @param decided null while the answer is still awaited */
    void finalApproval(DemoRun run, DemoStay s, LocalDateTime sent, LocalDateTime decided) {
        at(run, s, sent, "FINAL", () -> {
            Bill bill = store.find(Bill.class, store.bill(s));
            InsuranceCase c = store.find(InsuranceCase.class, s.insuranceId);
            BigDecimal copay = c.getCopayPercent() == null ? BigDecimal.ZERO : c.getCopayPercent();
            // A few items, such as gloves and registration, are never covered
            BigDecimal share = bill.getNetAmount().multiply(BigDecimal.valueOf(97).subtract(copay)).movePointLeft(2).setScale(0, RoundingMode.DOWN);
            submit(s, "FINAL", share.min(c.getAvailableBalance()));
        });
        if (decided != null) at(run, s, decided, "FINAL decision", () -> {
            InsurancePreAuth p = store.find(InsurancePreAuth.class, store.idBy(InsurancePreAuth.class, "insuranceCase.id", s.insuranceId));
            approve(run, s, run.chance(35) ? p.getRequestedAmount().multiply(new BigDecimal("0.96")).setScale(0, RoundingMode.DOWN) : p.getRequestedAmount());
        });
    }

    // ── After the discharge ───────────────────────────────────────────────────

    void claim(DemoRun run, DemoStay s) {
        if (!s.insured()) return;
        JsonNode claim = s.c.get("ins").get("claim");
        String stop = claim.path("stop").asText("");
        boolean papersMissing = "DOCUMENTS".equals(stop);
        LocalDate left = s.out.toLocalDate();
        int pace = Math.floorMod(s.name.hashCode(), 5);  // insurers are not all equally fast
        at(run, s, left.plusDays(2).atTime(11, 20), "claim", () -> {
            receive(s, "CLAIM", papersMissing ? LATE_PAPERS : Set.of());
            if (!papersMissing) insurance.submitClaim(s.insuranceId, Row.body("claimRemarks", "Uploaded on the insurer's portal, originals sent by courier"));
        });
        if (papersMissing) return;
        if (claim.has("query"))
            at(run, s, left.plusDays(6).atTime(14, 10), "claim query", () -> insurance.raiseQuery(s.insuranceId, Row.body(
                    "queryText", claim.get("query").asText(), "dueBy", HisClock.today().plusDays(10).atTime(17, 0).toString())));
        if ("SUBMITTED".equals(stop)) return;
        at(run, s, left.plusDays(8 + pace).atTime(15, 30), "claim decision", () -> {
            if ("REJECTED".equals(stop)) {
                insurance.decideClaim(s.insuranceId, Row.body("decision", "REJECTED", "claimRemarks", claim.get("reason").asText()));
                return;
            }
            BigDecimal claimed = store.find(InsuranceCase.class, s.insuranceId).getClaimAmount();
            boolean full = claim.get("pct").asDouble() == 1;
            insurance.decideClaim(s.insuranceId, Row.body("decision", "APPROVED", "claimApprovedAmount",
                    full ? claimed : claimed.multiply(claim.get("pct").decimalValue()).setScale(0, RoundingMode.DOWN),
                    "claimRemarks", full ? "Approved in full" : "Consumables and room rent above the policy limit are not payable"));
        });
        if (!stop.isEmpty()) return;
        at(run, s, left.plusDays(12 + 2 * pace).atTime(12, 10), "settlement", () -> {
            InsuranceCase c = store.find(InsuranceCase.class, s.insuranceId);
            BigDecimal tax = c.getClaimApprovedAmount().movePointLeft(1).setScale(2, RoundingMode.HALF_UP);
            insurance.settle(s.insuranceId, Row.body("settledAmount", c.getClaimApprovedAmount().subtract(tax), "tdsAmount", tax,
                    "disallowedAction", claim.path("action").asText("WRITE_OFF"), "settlementReference", "NEFT" + run.between(10000000, 99999999)));
        });
    }
}
