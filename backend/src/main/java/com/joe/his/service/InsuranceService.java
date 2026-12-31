package com.joe.his.service;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.insurance.*;
import com.joe.his.entity.master.InsurancePlan;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.user.AppUser.Role;
import com.joe.his.repository.*;
import com.joe.his.repository.billing.BillRepository;
import com.joe.his.repository.discharge.DischargeCaseRepository;
import com.joe.his.repository.insurance.*;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.billing.BillingService;
import com.joe.his.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

import static com.joe.his.util.BodyMapper.*;

/**
 * Cashless insurance for one admission:
 * eligibility → pre-authorization (initial, enhancement, final) → claim → settlement.
 * The approved total is written to the bill as the insurer's share.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class InsuranceService {

    private static final String LOG = "INSURANCE";
    private static final Set<String> PENDING = Set.of("SUBMITTED", "QUERY");

    private final InsuranceCaseRepository caseRepo;
    private final InsurancePreAuthRepository preAuthRepo;
    private final InsuranceQueryRepository queryRepo;
    private final InsuranceDocumentRepository documentRepo;
    private final AdmissionRepository admissionRepo;
    private final PayerRepository payerRepo;
    private final InsurancePlanRepository planRepo;
    private final BillRepository billRepo;
    private final DischargeCaseRepository dischargeRepo;
    private final BillingService billing;
    private final Locks locks;
    private final ActivityService activity;
    private final NotificationService notifications;
    private final PermissionGuard perm;
    private final BodyMapper mapper;

    // ── Case ──────────────────────────────────────────────────────────────────

    public InsuranceCase open(Long admissionId, Map<String, Object> body) {
        Admission a = admissionRepo.findById(admissionId).orElseThrow(() -> ApiException.notFound("Admission"));
        if (a.getStatus() == Admission.Status.PENDING) throw ApiException.conflict("The admission is not confirmed yet");
        locks.patient(a.getPatient().getId());
        if (!caseRepo.findLiveByAdmission(admissionId).isEmpty())
            throw ApiException.conflict("This admission already has an insurance case");
        Patient p = a.getPatient();
        InsuranceCase c = new InsuranceCase();
        c.setCaseNumber(Numbers.temporary());
        c.setAdmission(a);
        c.setPayer(p.getInsurancePayer());
        c.setPolicyNumber(p.getInsurancePolicyNumber());
        c.setMemberId(p.getInsuranceMemberId());
        c.setPolicyValidTo(p.getInsuranceValidityDate());
        c.setPolicyHolder(People.name(p));
        c.setRelationToPatient("Self");
        c.setEligibilityStatus("PENDING");
        c.setApprovedAmount(Money.ZERO);
        applyPolicy(c, body, true);
        if (c.getPayer() == null) throw ApiException.badRequest("Choose the insurer or corporate payer");
        caseRepo.save(c);
        c.setCaseNumber(Numbers.of("INS", c.getId()));
        for (String[] d : new String[][] {
                {"PREAUTH", "Insurance card or e-card", "Y"}, {"PREAUTH", "Photo ID of patient", "Y"},
                {"PREAUTH", "Pre-auth form signed by doctor", "Y"}, {"PREAUTH", "Admission note and first reports", "Y"},
                {"CLAIM", "Claim form signed by patient", "Y"}, {"CLAIM", "Final bill with break-up", "Y"},
                {"CLAIM", "Discharge summary", "Y"}, {"CLAIM", "Investigation reports", "Y"},
                {"CLAIM", "Pharmacy bills with prescriptions", "Y"}, {"CLAIM", "Implant invoice and stickers", "N"}})
            documentRepo.save(InsuranceDocument.builder().insuranceCase(c).stage(d[0]).name(d[1]).mandatory("Y".equals(d[2])).build());
        activity.log(LOG, c.getId(), "Case opened", c.getPayer().getPayerName() + " · policy " + orDash(c.getPolicyNumber()));
        return c;
    }

    public InsuranceCase update(Long id, Map<String, Object> body) {
        InsuranceCase c = locked(id);
        requireBeforeClaim(c);
        applyPolicy(c, body, false);
        activity.log(LOG, id, "Policy details updated", null);
        return c;
    }

    /** On a new case an empty field keeps what the patient's file or the plan says; later it clears the value. */
    private void applyPolicy(InsuranceCase c, Map<String, Object> body, boolean skipEmpty) {
        Map<String, Object> given = new LinkedHashMap<>(body);
        given.keySet().retainAll(Set.of("tpaName", "policyNumber", "memberId", "policyHolder", "relationToPatient", "policyValidTo", "sumInsured",
                "availableBalance", "copayPercent", "roomRentLimit", "remarks"));
        if (skipEmpty) given.keySet().removeIf(k -> str(body, k) == null);
        mapper.apply(c, given);
        if (id(body, "payerId") != null)
            c.setPayer(payerRepo.findById(id(body, "payerId")).orElseThrow(() -> ApiException.notFound("Payer")));
        if (id(body, "planId") != null) {
            InsurancePlan plan = planRepo.findById(id(body, "planId")).orElseThrow(() -> ApiException.notFound("Plan"));
            c.setPlan(plan);
            if (plan.getPayer() != null) c.setPayer(plan.getPayer());
            if (c.getSumInsured() == null) c.setSumInsured(plan.getIpdLimit() != null ? plan.getIpdLimit() : plan.getAnnualLimit());
            if (c.getCopayPercent() == null && plan.getCopayPercent() != null) c.setCopayPercent(BigDecimal.valueOf(plan.getCopayPercent()));
        }
        if (c.getAvailableBalance() == null) c.setAvailableBalance(c.getSumInsured());
    }

    public InsuranceCase checkEligibility(Long id, Map<String, Object> body) {
        InsuranceCase c = locked(id);
        requireBeforeClaim(c);
        String status = required(body, "eligibilityStatus", "Result");
        if (!Set.of("ELIGIBLE", "NOT_ELIGIBLE").contains(status)) throw ApiException.badRequest("Unknown result");
        c.setEligibilityStatus(status);
        c.setEligibilityReference(str(body, "eligibilityReference"));
        c.setEligibilityNotes(str(body, "eligibilityNotes"));
        if (money(body, "availableBalance") != null) c.setAvailableBalance(money(body, "availableBalance"));
        c.setEligibilityCheckedBy(perm.currentName());
        c.setEligibilityCheckedAt(HisClock.now());
        activity.log(LOG, id, "ELIGIBLE".equals(status) ? "Policy verified: eligible" : "Policy verified: not eligible", c.getEligibilityNotes());
        return c;
    }

    /** The patient will pay in cash instead. */
    public InsuranceCase cancel(Long id, String reason) {
        InsuranceCase c = locked(id);
        requireBeforeClaim(c);
        c.setStatus("CANCELLED");
        c.setClosedAt(HisClock.now());
        preAuthRepo.findByInsuranceCaseIdOrderByIdAsc(id).stream().filter(p -> PENDING.contains(p.getStatus())).forEach(p -> p.setStatus("CANCELLED"));
        closeQueries(id);
        caseRepo.flush();
        billing.updateInsuranceShare(c.getAdmission());
        activity.log(LOG, id, "Case cancelled, converted to self-pay", reason);
        return c;
    }

    // ── Pre-authorization ─────────────────────────────────────────────────────

    public InsurancePreAuth submitPreAuth(Long caseId, Map<String, Object> body) {
        InsuranceCase c = locked(caseId);
        requireBeforeClaim(c);
        if (!"ELIGIBLE".equals(c.getEligibilityStatus())) throw ApiException.conflict("Verify the policy before asking for approval");
        List<InsurancePreAuth> earlier = preAuthRepo.findByInsuranceCaseIdOrderByIdAsc(caseId);
        if (earlier.stream().anyMatch(p -> PENDING.contains(p.getStatus())))
            throw ApiException.conflict("The insurer has not decided the previous request yet");
        String type = required(body, "type", "Request type");
        boolean initialApproved = earlier.stream().anyMatch(p -> "INITIAL".equals(p.getType()) && "APPROVED".equals(p.getStatus()));
        if ("INITIAL".equals(type) && initialApproved) throw ApiException.conflict("Initial approval was already given. Ask for an enhancement.");
        if (!"INITIAL".equals(type) && !initialApproved) throw ApiException.conflict("Get the initial approval first");
        if ("FINAL".equals(type) && finalBill(c) == null) throw ApiException.conflict("Finalize the bill before asking for the final approval");
        BigDecimal amount = money(body, "requestedAmount");
        if (!Money.positive(amount)) throw ApiException.badRequest("Enter the amount to request");

        InsurancePreAuth p = mapper.apply(new InsurancePreAuth(), body, "status", "approvedAmount", "approvalReference", "decisionRemarks", "decidedBy", "decidedAt", "requestNumber");
        p.setInsuranceCase(c);
        p.setRequestedAmount(amount);
        p.setRequestNumber(Numbers.temporary());
        p.setRequestedAt(HisClock.now());
        p.setRequestedBy(perm.currentName());
        preAuthRepo.save(p);
        p.setRequestNumber(Numbers.of("PA", p.getId()));
        activity.log(LOG, caseId, label(type) + " approval requested", Money.rupees(amount) + " · " + p.getRequestNumber());
        return p;
    }

    public InsurancePreAuth decidePreAuth(Long preAuthId, Map<String, Object> body) {
        InsurancePreAuth p = preAuthRepo.findById(preAuthId).orElseThrow(() -> ApiException.notFound("Request"));
        InsuranceCase c = locked(p.getInsuranceCase().getId());
        locks.patient(c.getAdmission().getPatient().getId(), p);
        if (!PENDING.contains(p.getStatus())) throw ApiException.conflict("This request is already decided");
        String decision = required(body, "decision", "Decision");
        p.setDecisionRemarks(str(body, "decisionRemarks"));
        if ("APPROVED".equals(decision)) {
            BigDecimal amount = money(body, "approvedAmount");
            if (!Money.positive(amount)) throw ApiException.badRequest("Enter the approved amount");
            if (amount.compareTo(p.getRequestedAmount()) > 0) throw ApiException.badRequest("The approved amount is more than the " + Money.rupees(p.getRequestedAmount()) + " requested");
            BigDecimal total = "ENHANCEMENT".equals(p.getType()) ? Money.of(c.getApprovedAmount()).add(amount) : amount;
            if (c.getAvailableBalance() != null && total.compareTo(c.getAvailableBalance()) > 0)
                throw ApiException.badRequest("The total approval of " + Money.rupees(total) + " is more than the policy balance of " + Money.rupees(c.getAvailableBalance()));
            p.setApprovalReference(required(body, "approvalReference", "Approval reference"));
            p.setApprovedAmount(amount);
            c.setApprovedAmount(total);
        } else if ("REJECTED".equals(decision)) {
            required(body, "decisionRemarks", "Reason for rejection");
            p.setApprovedAmount(Money.ZERO);
        } else {
            throw ApiException.badRequest("Unknown decision");
        }
        p.setStatus(decision);
        p.setDecidedAt(HisClock.now());
        p.setDecidedBy(perm.currentName());
        closeQueries(c.getId());
        caseRepo.flush();
        billing.updateInsuranceShare(c.getAdmission());
        activity.log(LOG, c.getId(), label(p.getType()) + ("APPROVED".equals(decision) ? " approval received" : " approval rejected"),
                "APPROVED".equals(decision) ? Money.rupees(p.getApprovedAmount()) + " of " + Money.rupees(p.getRequestedAmount()) + " · ref " + p.getApprovalReference() : p.getDecisionRemarks());
        notifications.notifyRoles("INSURANCE", "PREAUTH_" + decision, label(p.getType()) + " approval " + decision.toLowerCase() + " for "
                + People.name(c.getAdmission().getPatient()) + " (" + c.getAdmission().getAdmissionNumber() + ")", c.getId(), Role.CASHIER);
        return p;
    }

    // ── Queries and documents ─────────────────────────────────────────────────

    public InsuranceQuery raiseQuery(Long caseId, Map<String, Object> body) {
        InsuranceCase c = locked(caseId);
        Optional<InsurancePreAuth> pending = preAuthRepo.findByInsuranceCaseIdOrderByIdAsc(caseId).stream().filter(p -> PENDING.contains(p.getStatus())).findFirst();
        boolean claim = "CLAIM_SUBMITTED".equals(c.getStatus());
        if (pending.isEmpty() && !claim) throw ApiException.conflict("Nothing is waiting with the insurer");
        InsuranceQuery q = mapper.apply(new InsuranceQuery(), body, "status", "response", "respondedAt", "respondedBy", "stage");
        required(body, "queryText", "Query");
        q.setInsuranceCase(c);
        q.setStage(claim ? "CLAIM" : "PREAUTH");
        q.setRaisedAt(HisClock.now());
        pending.ifPresent(p -> p.setStatus("QUERY"));
        queryRepo.save(q);
        activity.log(LOG, caseId, "Query from insurer", q.getQueryText());
        return q;
    }

    public InsuranceQuery answerQuery(Long queryId, Map<String, Object> body) {
        InsuranceQuery q = queryRepo.findById(queryId).orElseThrow(() -> ApiException.notFound("Query"));
        locks.patient(q.getInsuranceCase().getAdmission().getPatient().getId(), q);
        if (!"OPEN".equals(q.getStatus())) throw ApiException.conflict("This query is already closed");
        q.setResponse(required(body, "response", "Reply"));
        q.setRespondedAt(HisClock.now());
        q.setRespondedBy(perm.currentName());
        q.setStatus("ANSWERED");
        Long caseId = q.getInsuranceCase().getId();
        if (queryRepo.findByInsuranceCaseIdOrderByIdDesc(caseId).stream().noneMatch(x -> "OPEN".equals(x.getStatus())))
            preAuthRepo.findByInsuranceCaseIdOrderByIdAsc(caseId).stream().filter(p -> "QUERY".equals(p.getStatus())).forEach(p -> p.setStatus("SUBMITTED"));
        activity.log(LOG, caseId, "Query answered", q.getResponse());
        return q;
    }

    /** Once the insurer has decided, or the case is cancelled, nobody has to answer its open questions any more. */
    private void closeQueries(Long caseId) {
        queryRepo.findByInsuranceCaseIdOrderByIdDesc(caseId).stream().filter(q -> "OPEN".equals(q.getStatus())).forEach(q -> {
            q.setStatus("CLOSED");
            q.setRespondedAt(HisClock.now());
            q.setRespondedBy(perm.currentName());
        });
    }

    public void addDocument(Long caseId, Map<String, Object> body) {
        String stage = "CLAIM".equals(str(body, "stage")) ? "CLAIM" : "PREAUTH";
        documentRepo.save(InsuranceDocument.builder().insuranceCase(locked(caseId)).stage(stage)
                .name(required(body, "name", "Document name")).mandatory(bool(body, "mandatory")).build());
    }

    public void markDocument(Long documentId, Map<String, Object> body) {
        InsuranceDocument d = documentRepo.findById(documentId).orElseThrow(() -> ApiException.notFound("Document"));
        boolean received = bool(body, "received");
        d.setReceived(received);
        d.setReceivedAt(received ? HisClock.now() : null);
        d.setReceivedBy(received ? perm.currentName() : null);
        if (body.containsKey("remarks")) d.setRemarks(str(body, "remarks"));
    }

    // ── Claim ─────────────────────────────────────────────────────────────────

    /** First submission, or an appeal after a rejection. */
    public InsuranceCase submitClaim(Long caseId, Map<String, Object> body) {
        InsuranceCase c = locked(caseId);
        boolean appeal = "CLAIM_REJECTED".equals(c.getStatus());
        if (!appeal && !"OPEN".equals(c.getStatus())) throw ApiException.conflict("The claim is already submitted");
        Bill bill = finalBill(c);
        if (bill == null) throw ApiException.conflict("Finalize the bill before submitting the claim");
        if (!hasFinalApproval(c)) throw ApiException.conflict("Get the insurer's final approval before submitting the claim");
        List<String> missing = documentRepo.findByInsuranceCaseIdOrderByIdAsc(caseId).stream()
                .filter(d -> "CLAIM".equals(d.getStage()) && d.getMandatory() && !d.getReceived()).map(InsuranceDocument::getName).toList();
        if (!missing.isEmpty()) throw ApiException.conflict("Documents still missing: " + String.join(", ", missing));
        if (appeal) required(body, "claimRemarks", "Grounds for the appeal");
        c.setClaimNumber(c.getClaimNumber() != null ? c.getClaimNumber() : Numbers.of("CLM", c.getId()));
        c.setClaimAmount(bill.getInsuranceAmount());
        c.setClaimSubmittedAt(HisClock.now());
        c.setClaimSubmittedBy(perm.currentName());
        c.setClaimRemarks(str(body, "claimRemarks"));
        c.setClaimDecidedAt(null);
        c.setStatus("CLAIM_SUBMITTED");
        activity.log(LOG, caseId, appeal ? "Claim appealed" : "Claim submitted", Money.rupees(c.getClaimAmount()) + " · " + c.getClaimNumber());
        return c;
    }

    public InsuranceCase decideClaim(Long caseId, Map<String, Object> body) {
        InsuranceCase c = locked(caseId);
        if (!"CLAIM_SUBMITTED".equals(c.getStatus())) throw ApiException.conflict("No claim is waiting for a decision");
        boolean approved = "APPROVED".equals(required(body, "decision", "Decision"));
        c.setClaimRemarks(str(body, "claimRemarks"));
        if (approved) {
            BigDecimal amount = money(body, "claimApprovedAmount");
            if (!Money.positive(amount) || amount.compareTo(c.getClaimAmount()) > 0)
                throw ApiException.badRequest("The approved amount must be between 1 and the " + Money.rupees(c.getClaimAmount()) + " claimed");
            c.setClaimApprovedAmount(amount);
        } else {
            required(body, "claimRemarks", "Reason for rejection");
            c.setClaimApprovedAmount(Money.ZERO);
        }
        c.setClaimDecidedAt(HisClock.now());
        c.setStatus(approved ? "CLAIM_APPROVED" : "CLAIM_REJECTED");
        closeQueries(caseId);
        activity.log(LOG, caseId, approved ? "Claim approved" : "Claim rejected",
                approved ? Money.rupees(c.getClaimApprovedAmount()) + " of " + Money.rupees(c.getClaimAmount()) : c.getClaimRemarks());
        return c;
    }

    /** Records the insurer's payment. Whatever it did not pay is written off or moved to the patient. */
    public InsuranceCase settle(Long caseId, Map<String, Object> body) {
        InsuranceCase c = locked(caseId);
        if (!"CLAIM_APPROVED".equals(c.getStatus())) throw ApiException.conflict("The claim is not approved yet");
        BigDecimal paid = Money.of(money(body, "settledAmount")), tds = Money.of(money(body, "tdsAmount"));
        if (!Money.positive(paid) || tds.signum() < 0) throw ApiException.badRequest("Enter the amount received");
        if (paid.add(tds).compareTo(c.getClaimApprovedAmount()) > 0)
            throw ApiException.badRequest("Payment and TDS together are more than the " + Money.rupees(c.getClaimApprovedAmount()) + " approved");
        BigDecimal disallowed = c.getClaimAmount().subtract(paid).subtract(tds);
        close(c, paid, tds, disallowed, body);
        activity.log(LOG, caseId, "Claim settled", "Received " + Money.rupees(paid) + (tds.signum() > 0 ? ", TDS " + Money.rupees(tds) : "")
                + (disallowed.signum() > 0 ? ", disallowed " + Money.rupees(disallowed) + " (" + label(c.getDisallowedAction()).toLowerCase() + ")" : ""));
        return c;
    }

    /** Accepts a rejected claim: nothing will come from the insurer. */
    public InsuranceCase acceptRejection(Long caseId, Map<String, Object> body) {
        InsuranceCase c = locked(caseId);
        if (!"CLAIM_REJECTED".equals(c.getStatus())) throw ApiException.conflict("The claim was not rejected");
        close(c, Money.ZERO, Money.ZERO, c.getClaimAmount(), body);
        activity.log(LOG, caseId, "Rejection accepted", Money.rupees(c.getClaimAmount()) + " " + label(c.getDisallowedAction()).toLowerCase());
        return c;
    }

    private void close(InsuranceCase c, BigDecimal paid, BigDecimal tds, BigDecimal disallowed, Map<String, Object> body) {
        String action = null;
        if (disallowed.signum() > 0) {
            action = required(body, "disallowedAction", "What to do with the disallowed " + Money.rupees(disallowed));
            if (!Set.of("WRITE_OFF", "RECOVER_FROM_PATIENT").contains(action)) throw ApiException.badRequest("Unknown action");
        }
        String reference = paid.signum() > 0 ? required(body, "settlementReference", "Bank reference") : str(body, "settlementReference");
        Bill bill = finalBill(c);
        if (bill == null) throw ApiException.conflict("The bill is not finalized");
        c.setSettledAmount(paid);
        c.setTdsAmount(tds);
        c.setDisallowedAmount(disallowed);
        c.setDisallowedAction(action);
        c.setSettlementReference(reference);
        c.setSettledAt(HisClock.now());
        c.setClosedAt(HisClock.now());
        c.setStatus(paid.signum() > 0 ? "SETTLED" : "CLOSED");
        billing.settleInsurance(bill.getId(), paid, tds, disallowed, "RECOVER_FROM_PATIENT".equals(action), reference);
    }

    // ── Reading ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> worklist() {
        Set<Long> leaving = dischargeRepo.findByStatusOrderById("IN_PROGRESS").stream().map(d -> d.getAdmission().getId()).collect(Collectors.toSet());
        Map<Long, InsurancePreAuth> pending = preAuthRepo.findByStatusInOrderById(PENDING).stream().collect(Collectors.toMap(p -> p.getInsuranceCase().getId(), p -> p, (a, b) -> b));
        Map<Long, InsuranceQuery> queries = queryRepo.findByStatusOrderById("OPEN").stream().collect(Collectors.toMap(q -> q.getInsuranceCase().getId(), q -> q, (a, b) -> b));
        return caseRepo.findAllByOrderByIdDesc().stream().map(c -> {
            Map<String, Object> row = new LinkedHashMap<>();
            Bill bill = bill(c);
            row.put("case", c);
            row.put("step", step(c, bill));
            row.put("dischargeInProgress", leaving.contains(c.getAdmission().getId()));
            row.put("request", pending.get(c.getId()));  // waiting with the insurer
            row.put("query", queries.get(c.getId()));    // waiting for our answer
            row.put("billAmount", bill != null ? bill.getNetAmount() : Money.ZERO);
            return row;
        }).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> view(Long id) {
        InsuranceCase c = find(id);
        Bill bill = bill(c);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("case", c);
        out.put("step", step(c, bill));
        out.put("bill", bill);
        out.put("dischargeInProgress", dischargeRepo.findLiveByAdmission(c.getAdmission().getId()).stream().anyMatch(d -> "IN_PROGRESS".equals(d.getStatus())));
        out.put("preAuths", preAuthRepo.findByInsuranceCaseIdOrderByIdAsc(id));
        out.put("queries", queryRepo.findByInsuranceCaseIdOrderByIdDesc(id));
        out.put("documents", documentRepo.findByInsuranceCaseIdOrderByIdAsc(id));
        out.put("timeline", activity.timeline(LOG, id));
        return out;
    }

    /** Admissions with an insurer or corporate payer that nobody has opened a case for. */
    @Transactional(readOnly = true)
    public List<Admission> withoutCase() {
        Set<Long> covered = caseRepo.findAll().stream().map(c -> c.getAdmission().getId()).collect(Collectors.toSet());
        return admissionRepo.findInHouse().stream()
                .filter(a -> !covered.contains(a.getId()))
                .filter(a -> a.getPatient().getInsurancePayer() != null
                        || (a.getPayer() != null && !Set.of("cash", "self-pay").contains(a.getPayer().toLowerCase())))
                .toList();
    }

    /** What the insurance desk has to do next. */
    private String step(InsuranceCase c, Bill bill) {
        if (!"OPEN".equals(c.getStatus())) return c.getStatus();
        if (!"ELIGIBLE".equals(c.getEligibilityStatus())) return "NOT_ELIGIBLE".equals(c.getEligibilityStatus()) ? "NOT_ELIGIBLE" : "VERIFY_POLICY";
        List<InsurancePreAuth> all = preAuthRepo.findByInsuranceCaseIdOrderByIdAsc(c.getId());
        if (all.isEmpty()) return "SEND_PREAUTH";
        InsurancePreAuth last = all.get(all.size() - 1);
        if ("QUERY".equals(last.getStatus())) return "ANSWER_QUERY";
        if ("SUBMITTED".equals(last.getStatus())) return "WAITING_INSURER";
        if (all.stream().noneMatch(p -> "APPROVED".equals(p.getStatus()))) return "PREAUTH_REJECTED";
        if (hasFinalApproval(c)) return "SUBMIT_CLAIM";
        return bill != null && BillingService.FINALIZED.equals(bill.getStage()) ? "SEND_FINAL" : "APPROVED";
    }

    private boolean hasFinalApproval(InsuranceCase c) {
        return preAuthRepo.findByInsuranceCaseIdOrderByIdAsc(c.getId()).stream()
                .anyMatch(p -> "FINAL".equals(p.getType()) && "APPROVED".equals(p.getStatus()));
    }

    private Bill bill(InsuranceCase c) {
        return billRepo.findLiveByAdmission(c.getAdmission().getId()).stream().findFirst().orElse(null);
    }

    private Bill finalBill(InsuranceCase c) {
        Bill b = bill(c);
        return b != null && BillingService.FINALIZED.equals(b.getStage()) ? b : null;
    }

    private InsuranceCase locked(Long id) {
        InsuranceCase c = find(id);
        return locks.patient(c.getAdmission().getPatient().getId(), c);
    }

    private InsuranceCase find(Long id) { return caseRepo.findById(id).orElseThrow(() -> ApiException.notFound("Insurance case")); }

    private static void requireBeforeClaim(InsuranceCase c) {
        if (!"OPEN".equals(c.getStatus())) throw ApiException.conflict("The case is already at the claim stage or closed");
    }

    private static String label(String key) {
        String s = key.replace('_', ' ').toLowerCase();
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private static String orDash(String s) { return s == null ? "—" : s; }
}
