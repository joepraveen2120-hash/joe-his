package com.joe.his.service;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.discharge.*;
import com.joe.his.entity.icu.IcuDevice;
import com.joe.his.entity.icu.IcuStay;
import com.joe.his.entity.insurance.InsuranceCase;
import com.joe.his.entity.ipd.*;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.ot.OtProcedure;
import com.joe.his.entity.pharmacy.PharmacyOrder;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.entity.user.AppUser.Role;
import com.joe.his.repository.*;
import com.joe.his.repository.billing.BillRepository;
import com.joe.his.repository.discharge.*;
import com.joe.his.repository.emergency.EmergencyVisitRepository;
import com.joe.his.repository.icu.*;
import com.joe.his.repository.insurance.*;
import com.joe.his.repository.ipd.*;
import com.joe.his.repository.ot.*;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.billing.BillingService;
import com.joe.his.service.lab.LabCatalogue;
import com.joe.his.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

import static com.joe.his.util.BodyMapper.*;

/**
 * Discharge order → approved summary → department clearances → counselling → gate pass → exit → bed cleaned.
 * What each department still has pending is read live from its own module.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class DischargeService {

    private static final String LOG = "DISCHARGE";
    private static final Set<String> TYPES = Set.of("REGULAR", "AGAINST_MEDICAL_ADVICE", "TRANSFERRED", "EXPIRED", "ABSCONDED");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd MMM");

    private final DischargeCaseRepository caseRepo;
    private final DischargeClearanceRepository clearanceRepo;
    private final DischargeSummaryRepository summaryRepo;
    private final AdmissionRepository admissionRepo;
    private final IpdEncounterRepository encounterRepo;
    private final DoctorRoundRepository roundRepo;
    private final MedicationAdministrationRepository marRepo;
    private final NursingAssessmentRepository assessmentRepo;
    private final LabOrderRepository labRepo;
    private final RadiologyOrderRepository radiologyRepo;
    private final PharmacyOrderRepository pharmacyRepo;
    private final OtSurgeryRequestRepository surgeryRepo;
    private final OtProcedureRepository procedureRepo;
    private final IcuStayRepository icuStayRepo;
    private final IcuDeviceRepository deviceRepo;
    private final InsuranceCaseRepository insuranceRepo;
    private final InsurancePreAuthRepository preAuthRepo;
    private final BillRepository billRepo;
    private final EmergencyVisitRepository emergencyRepo;
    private final LabCatalogue catalogue;
    private final BillingService billing;
    private final BedService beds;
    private final Locks locks;
    private final AfterDischargeService afterDischarge;
    private final ActivityService activity;
    private final NotificationService notifications;
    private final PermissionGuard perm;
    private final BodyMapper mapper;

    // ── Order ─────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public boolean canStart(Long admissionId) { return caseRepo.findLiveByAdmission(admissionId).isEmpty(); }

    public DischargeCase start(Long admissionId, Map<String, Object> body) {
        Admission a = admissionRepo.findById(admissionId).orElseThrow(() -> ApiException.notFound("Admission"));
        locks.patient(a.getPatient().getId(), a);
        if (!a.isInHouse()) throw ApiException.conflict("The patient is not admitted");
        if (!canStart(admissionId)) throw ApiException.conflict("A discharge is already in progress for this patient");
        String type = required(body, "dischargeType", "Discharge type");
        if (!TYPES.contains(type)) throw ApiException.badRequest("Unknown discharge type");

        DischargeCase c = new DischargeCase();
        c.setCaseNumber(Numbers.temporary());
        c.setAdmission(a);
        c.setDischargeType(type);
        c.setOrderedBy(str(body, "orderedBy") != null ? str(body, "orderedBy") : People.name(a.getDoctor()));
        c.setOrderedAt(HisClock.now());
        c.setPlannedAt(str(body, "plannedAt") != null ? LocalDateTime.parse(str(body, "plannedAt")) : null);
        c.setReason(str(body, "reason"));
        if (emergencyRepo.existsByAdmissionIdAndMedicoLegalTrue(admissionId)) c.setMedicoLegal(true);
        caseRepo.save(c);
        c.setCaseNumber(Numbers.of("DIS", c.getId()));

        List<String> departments = new ArrayList<>();
        // Nobody can be asked to clear a patient who has already walked out
        if (!"ABSCONDED".equals(type)) {
            departments.addAll(List.of("NURSING", "PHARMACY", "LAB", "RADIOLOGY"));
            if (!surgeryRepo.findByAdmissionIdOrderByCreatedDateDesc(admissionId).isEmpty()) departments.add("OT");
            if (!"EXPIRED".equals(type)) departments.add("DIETARY");
            if (!insuranceRepo.findLiveByAdmission(admissionId).isEmpty()) departments.add("INSURANCE");
            departments.add("BILLING");
        }
        departments.forEach(d -> clearanceRepo.save(DischargeClearance.builder().dischargeCase(c).department(d).build()));

        activity.log(LOG, c.getId(), "Discharge ordered", label(type) + " by " + c.getOrderedBy() + (c.getReason() != null ? " – " + c.getReason() : ""));
        List<Role> inform = new ArrayList<>(List.of(Role.NURSE, Role.PHARMACIST, Role.CASHIER));
        if (departments.contains("INSURANCE")) inform.add(Role.INSURANCE_COORDINATOR);
        notifications.notifyRoles("DISCHARGE", "DISCHARGE_ORDERED", "Discharge ordered for " + People.name(a.getPatient())
                + " (" + (a.getWard() != null ? a.getWard().getWardName() : a.getAdmissionNumber()) + "). Please clear your department.", c.getId(), inform.toArray(Role[]::new));
        return c;
    }

    public void cancel(Long caseId, String reason) {
        DischargeCase c = open(caseId);
        c.setStatus("CANCELLED");
        c.setCancelReason(reason);
        activity.log(LOG, caseId, "Discharge cancelled, patient stays", reason);
    }

    // ── Summary ───────────────────────────────────────────────────────────────

    public void saveSummary(Long caseId, Map<String, Object> body) {
        DischargeCase c = open(caseId);
        if (c.getSummaryApprovedAt() != null) throw ApiException.conflict("The summary is approved. Reopen it to make changes.");
        DischargeSummary s = summaryRepo.findByAdmissionId(c.getAdmission().getId()).orElseGet(DischargeSummary::new);
        mapper.apply(s, body, "admission", "dischargedAt", "dischargeType");
        s.setAdmission(c.getAdmission());
        s.setDischargeType(c.getDischargeType());
        // The column is mandatory; the real time is set when the patient leaves
        if (s.getDischargedAt() == null) s.setDischargedAt(HisClock.now());
        if (s.getGeneratedBy() == null) s.setGeneratedBy("MANUAL");
        summaryRepo.save(s);
        activity.log(LOG, caseId, "Summary saved", null);
    }

    public void approveSummary(Long caseId) {
        DischargeCase c = open(caseId);
        if (!perm.isRole(Role.DOCTOR, Role.ADMIN)) throw ApiException.forbidden("Only a doctor can approve the summary");
        if (c.getSummaryApprovedAt() != null) throw ApiException.conflict("The summary was already approved by " + c.getSummaryApprovedBy());
        DischargeSummary s = summaryRepo.findByAdmissionId(c.getAdmission().getId()).orElseThrow(() -> ApiException.conflict("Write the summary first"));
        List<String> missing = new ArrayList<>();
        if (blank(s.getFinalDiagnosis())) missing.add("final diagnosis");
        if (blank(s.getHospitalCourse())) missing.add("hospital course");
        if (blank(s.getConditionAtDischarge())) missing.add("condition at discharge");
        if (goesHome(c)) {
            if (blank(s.getMedicationsOnDischarge())) missing.add("medicines on discharge");
            if (blank(s.getFollowUpInstructions())) missing.add("follow-up instructions");
        }
        if (!missing.isEmpty()) throw ApiException.badRequest("Fill in: " + String.join(", ", missing));
        s.setDischargeType(c.getDischargeType());  // it may come from an earlier order that was cancelled
        c.setSummaryApprovedBy(perm.currentName());
        c.setSummaryApprovedAt(HisClock.now());
        activity.log(LOG, caseId, "Summary approved", null);
    }

    public void reopenSummary(Long caseId) {
        DischargeCase c = open(caseId);
        if (c.getGatePassAt() != null) throw ApiException.conflict("The gate pass is already issued");
        c.setSummaryApprovedAt(null);
        c.setSummaryApprovedBy(null);
        activity.log(LOG, caseId, "Summary reopened for changes", null);
    }

    /** A first draft written from the chart, for the doctor to edit. Nothing is saved. */
    @Transactional(readOnly = true)
    public Map<String, Object> draftSummary(Long caseId) {
        DischargeCase c = find(caseId);
        Admission a = c.getAdmission();
        LocalDate first = a.getAdmissionDate().toLocalDate();
        IpdEncounter encounter = encounterRepo.findByAdmissionId(a.getId()).orElse(null);

        List<DoctorRound> rounds = new ArrayList<>(roundRepo.findByAdmissionIdOrderByRoundAtDescIdDesc(a.getId()));
        Collections.reverse(rounds);
        List<String> course = new ArrayList<>();
        for (DoctorRound r : rounds) {
            String note = join(". ", r.getAssessment(), r.getPlan());
            if (!note.isEmpty()) course.add("Day " + (ChronoUnit.DAYS.between(first, r.getRoundAt().toLocalDate()) + 1) + " (" + r.getRoundAt().format(DAY) + "): " + note);
        }
        List<String> procedures = procedureRepo.findByAdmissionIdOrderByCreatedDateDesc(a.getId()).stream()
                .map(p -> p.getProcedureName() + (p.getStartTime() != null ? " on " + p.getStartTime().format(DAY) : "")).toList();
        for (IcuStay s : icuStays(a))
            course.add("ICU care from " + s.getAdmittedAt().format(DAY) + (s.getEndedAt() != null ? " to " + s.getEndedAt().format(DAY) : "") + (s.getReason() != null ? " for " + s.getReason() : ""));

        List<String> findings = new ArrayList<>();
        Function<LabOrder, String> written = catalogue.written();
        labs(a).stream().filter(o -> !blank(o.getResult())).limit(12)
                .forEach(o -> findings.add(o.getTestName() + ": " + written.apply(o)));
        scans(a).stream().filter(o -> !blank(o.getImpression())).forEach(o -> findings.add(o.getProcedure() + ": " + o.getImpression()));

        // Oral medicines given in the last two days are the likely home medicines
        LocalDateTime recent = HisClock.now().minusDays(2);
        Set<String> medicines = marRepo.findByAdmissionIdAndStatusOrderById(a.getId(), "ADMINISTERED").stream()
                .filter(m -> m.getAdministeredTime() != null && m.getAdministeredTime().isAfter(recent) && m.getRoute() != null && m.getRoute().toUpperCase().matches("ORAL|PO"))
                .map(m -> join(" ", m.getMedicationName(), m.getDose())).collect(Collectors.toCollection(LinkedHashSet::new));

        Map<String, Object> d = new LinkedHashMap<>();
        d.put("conditionAtDischarge", "EXPIRED".equals(c.getDischargeType()) ? "EXPIRED" : "STABLE");
        d.put("chiefPresentingComplaints", a.getAdmissionReason());
        d.put("finalDiagnosis", encounter != null ? encounter.getAdmissionDiagnosis() : a.getAdmissionReason());
        d.put("icd10Code", encounter != null ? encounter.getIcd10Code() : null);
        d.put("hospitalCourse", String.join("\n", course));
        d.put("significantFindings", String.join("\n", findings));
        d.put("proceduresPerformed", procedures.isEmpty() ? "None" : String.join("\n", procedures));
        if (goesHome(c)) {
            d.put("medicationsOnDischarge", String.join("\n", medicines));
            d.put("followUpInstructions", "Review with " + People.name(a.getDoctor()) + (a.getDepartment() != null ? " in " + a.getDepartment().getName() + " OPD" : ""));
            d.put("followUpDate", HisClock.today().plusDays(7));
            assessmentRepo.findByAdmissionIdOrderById(a.getId()).stream().map(NursingAssessment::getDietType).filter(Objects::nonNull).reduce((x, y) -> y)
                    .ifPresent(diet -> d.put("dietaryAdvice", diet + " diet"));
        }
        return d;
    }

    // ── Clearances ────────────────────────────────────────────────────────────

    public void clear(Long caseId, String department, Map<String, Object> body) {
        DischargeCase c = open(caseId);
        DischargeClearance clearance = clearanceRepo.findByDischargeCaseIdOrderByIdAsc(caseId).stream()
                .filter(x -> x.getDepartment().equals(department)).findFirst().orElseThrow(() -> ApiException.notFound("Department"));
        if (!mayClear(department)) throw ApiException.forbidden("Your account cannot clear " + label(department));
        if (!"PENDING".equals(clearance.getStatus())) throw ApiException.conflict(label(department) + " was already cleared by " + clearance.getClearedBy());
        List<String> pending = pending(c.getAdmission(), department);
        boolean override = bool(body, "override");
        if (!pending.isEmpty()) {
            if (!override) throw ApiException.conflict(label(department) + " cannot be cleared: " + String.join("; ", pending));
            if ("BILLING".equals(department) && !perm.isRole(Role.ADMIN))
                throw ApiException.forbidden("Only an administrator can release a patient with an unsettled bill");
            required(body, "remarks", "Reason for clearing with items pending");
        }
        clearance.setStatus(pending.isEmpty() ? "CLEARED" : "OVERRIDDEN");
        clearance.setRemarks(str(body, "remarks"));
        clearance.setClearedBy(perm.currentName());
        clearance.setClearedAt(HisClock.now());
        activity.log(LOG, caseId, label(department) + (pending.isEmpty() ? " cleared" : " cleared with items pending"),
                pending.isEmpty() ? clearance.getRemarks() : String.join("; ", pending) + " – " + clearance.getRemarks());
    }

    private boolean mayClear(String department) {
        return switch (department) {
            case "BILLING" -> perm.has("BILLING_EDIT");
            case "INSURANCE" -> perm.has("INSURANCE_EDIT");
            case "NURSING", "DIETARY" -> perm.has("NURSING_EDIT", "DISCHARGE_EDIT");
            default -> perm.has(department + "_EDIT", "DISCHARGE_EDIT");
        };
    }

    /** What still has to be done in a department before the patient can leave. Empty means ready to clear. */
    private List<String> pending(Admission a, String department) {
        List<String> out = new ArrayList<>();
        switch (department) {
            case "NURSING" -> {
                long due = marRepo.findByAdmissionIdAndStatusOrderById(a.getId(), "DUE").stream()
                        .filter(m -> m.getScheduledTime() == null || m.getScheduledTime().isBefore(HisClock.now())).count();
                if (due > 0) out.add(due + (due == 1 ? " medicine dose is" : " medicine doses are") + " due and not recorded");
                for (IcuStay s : icuStays(a))
                    deviceRepo.findByStayIdOrderByRecordedAtDescIdDesc(s.getId()).stream().filter(d -> d.getRemovedAt() == null).map(IcuDevice::getType)
                            .forEach(t -> out.add(label(t) + " not recorded as removed"));
            }
            case "PHARMACY" -> pharmacyRepo.findByPatientIdOrderByIdDesc(a.getPatient().getId()).stream()
                    .filter(o -> during(a, o.getCreatedDate()) && PharmacyOrder.Status.OPEN.contains(o.getStatus()))
                    .forEach(o -> out.add("Order " + o.getOrderNumber() + " not dispensed"));
            case "LAB" -> labs(a).stream().filter(o -> !Set.of(LabOrder.Status.RELEASED, LabOrder.Status.REJECTED).contains(o.getStatus()))
                    .forEach(o -> out.add(o.getTestName() + " report not released"));
            case "RADIOLOGY" -> scans(a).stream().filter(o -> !Set.of(RadiologyOrder.Status.APPROVED, RadiologyOrder.Status.DELIVERED).contains(o.getStatus()))
                    .forEach(o -> out.add(o.getProcedure() + " report not approved"));
            case "OT" -> surgeryRepo.findByAdmissionIdOrderByCreatedDateDesc(a.getId()).stream()
                    .filter(r -> r.getStatus() != null && Set.of("PENDING", "SCHEDULED", "IN_PROGRESS").contains(r.getStatus()))
                    .forEach(r -> out.add(r.getProposedProcedure() + " is still " + label(r.getStatus()).toLowerCase()));
            case "DIETARY" -> {
                if (summaryRepo.findByAdmissionId(a.getId()).filter(s -> !blank(s.getDietaryAdvice())).isEmpty()) out.add("Diet advice is not in the summary");
            }
            case "INSURANCE" -> insuranceRepo.findLiveByAdmission(a.getId()).stream().findFirst().ifPresent(ins -> {
                boolean approved = !"OPEN".equals(ins.getStatus()) || preAuthRepo.findByInsuranceCaseIdOrderByIdAsc(ins.getId()).stream()
                        .anyMatch(p -> "FINAL".equals(p.getType()) && "APPROVED".equals(p.getStatus()));
                if (!approved) out.add("Final approval not received from " + payerName(ins));
            });
            default -> billingPending(a, out);
        }
        return out;
    }

    private void billingPending(Admission a, List<String> out) {
        Bill bill = billRepo.findLiveByAdmission(a.getId()).stream().findFirst().orElse(null);
        if (bill == null || !BillingService.FINALIZED.equals(bill.getStage())) { out.add("The bill is not finalized"); return; }
        int missed = billing.missedCharges(bill).size();
        if (missed > 0) out.add(missed + (missed == 1 ? " charge was" : " charges were") + " added after the bill was finalized");
        BigDecimal balance = Money.of(bill.getPatientBalance());
        if (balance.signum() > 0) out.add(Money.rupees(balance) + " is due from the patient");
        if (balance.signum() < 0) out.add(Money.rupees(balance.negate()) + " must be refunded to the patient");
    }

    // ── Counselling, special cases, gate pass ─────────────────────────────────

    public void counsel(Long caseId, Map<String, Object> body) {
        DischargeCase c = open(caseId);
        required(body, "counselledPerson", "Who was counselled");
        for (String f : List.of("medicinesExplained", "dietExplained", "followUpExplained", "warningSignsExplained", "documentsHandedOver"))
            if (!bool(body, f)) throw ApiException.badRequest("Tick every item before saving");
        if ("AGAINST_MEDICAL_ADVICE".equals(c.getDischargeType())) {
            if (!bool(body, "lamaFormSigned")) throw ApiException.badRequest("The patient or family must sign the LAMA form");
            required(body, "lamaWitness", "Witness");
        }
        for (String f : List.of("medicinesExplained", "dietExplained", "followUpExplained", "warningSignsExplained", "documentsHandedOver",
                "counselledPerson", "counselledRelation", "counsellingRemarks", "lamaFormSigned", "lamaWitness"))
            if (body.get(f) != null) mapper.apply(c, Map.of(f, body.get(f)));
        c.setCounselledBy(perm.currentName());
        c.setCounselledAt(HisClock.now());
        activity.log(LOG, caseId, "Counselling done", c.getCounselledPerson() + (c.getCounselledRelation() != null ? " (" + c.getCounselledRelation() + ")" : ""));
    }

    /** Details needed only for a referral to another hospital or a death. */
    public void saveDetails(Long caseId, Map<String, Object> body) {
        DischargeCase c = open(caseId);
        if ("TRANSFERRED".equals(c.getDischargeType())) {
            required(body, "referredTo", "Receiving hospital");
            required(body, "transportMode", "Transport");
        } else if ("EXPIRED".equals(c.getDischargeType())) {
            required(body, "deathAt", "Time of death");
            required(body, "causeOfDeath", "Cause of death");
            required(body, "deathCertificateNumber", "Death certificate number");
            required(body, "bodyHandedTo", "Person receiving the body");
        } else {
            throw ApiException.badRequest("No extra details are needed for this discharge type");
        }
        for (String f : List.of("referredTo", "transportMode", "deathAt", "causeOfDeath", "deathCertificateNumber", "bodyHandedTo", "bodyHandedRelation", "medicoLegal"))
            if (body.get(f) != null) mapper.apply(c, Map.of(f, body.get(f)));
        if (c.getDeathAt() != null && (c.getDeathAt().isAfter(HisClock.now()) || c.getDeathAt().isBefore(c.getAdmission().getAdmissionDate().truncatedTo(ChronoUnit.MINUTES))))
            throw ApiException.badRequest("The time of death must be between admission and now");
        activity.log(LOG, caseId, "TRANSFERRED".equals(c.getDischargeType()) ? "Referral details saved" : "Death details saved", null);
    }

    public void issueGatePass(Long caseId, Map<String, Object> body) {
        DischargeCase c = open(caseId);
        if ("ABSCONDED".equals(c.getDischargeType())) throw ApiException.conflict("No gate pass is needed for a patient who absconded");
        if (c.getGatePassAt() != null) throw ApiException.conflict("The gate pass is already issued");
        List<String> blockers = steps(c).stream().filter(s -> List.of("SUMMARY", "DETAILS", "CLEARANCE", "COUNSELLING").contains(s.get("key")) && !(Boolean) s.get("done"))
                .map(s -> (String) s.get("label")).toList();
        if (!blockers.isEmpty()) throw ApiException.conflict("Not finished yet: " + String.join(", ", blockers));
        // Something may have been added to the bill after the cashier cleared it
        boolean overridden = clearanceRepo.findByDischargeCaseIdOrderByIdAsc(caseId).stream().anyMatch(x -> "BILLING".equals(x.getDepartment()) && "OVERRIDDEN".equals(x.getStatus()));
        List<String> dues = overridden ? List.of() : pending(c.getAdmission(), "BILLING");
        if (!dues.isEmpty()) throw ApiException.conflict("Billing changed after it was cleared: " + String.join("; ", dues));
        c.setEscortName(required(body, "escortName", "Accompanied by"));
        c.setGatePassNumber(Numbers.of("GP", c.getId()));
        c.setGatePassBy(perm.currentName());
        c.setGatePassAt(HisClock.now());
        activity.log(LOG, caseId, "Gate pass issued", c.getGatePassNumber() + ", with " + c.getEscortName());
    }

    // ── Exit and bed ──────────────────────────────────────────────────────────

    public void exit(Long caseId) {
        DischargeCase c = open(caseId);
        boolean absconded = "ABSCONDED".equals(c.getDischargeType());
        if (!absconded && c.getGatePassAt() == null) throw ApiException.conflict("Issue the gate pass first");
        LocalDateTime now = HisClock.now();
        Admission a = c.getAdmission();

        DischargeSummary summary = summaryRepo.findByAdmissionId(a.getId()).orElse(null);
        if (summary != null) {
            summary.setDischargedAt(now);
            a.setFinalDiagnosis(summary.getFinalDiagnosis());
            a.setDischargeSummary(summary.getHospitalCourse());
        }
        a.setDischargeType(c.getDischargeType());
        a.setDischargeDate(now);
        a.setStatus(Admission.Status.DISCHARGED);
        admissionRepo.save(a);

        c.setReleasedBed(a.getBed());
        beds.free(a.getBed(), "MAINTENANCE");
        c.setExitedAt(now);
        c.setExitedBy(perm.currentName());
        c.setStatus("COMPLETED");
        afterDischarge.run(a, Boolean.TRUE.equals(c.getMedicoLegal()));
        activity.log(LOG, caseId, absconded ? "Recorded as absconded" : "Patient left the hospital",
                a.getBed() != null ? "Bed " + a.getBed().getBedNumber() + " sent for cleaning" : null);
    }

    public void bedCleaned(Long caseId) {
        DischargeCase c = locked(caseId);
        if (c.getReleasedBed() == null || c.getBedCleanedAt() != null) throw ApiException.conflict("No bed is waiting for cleaning");
        if ("MAINTENANCE".equals(c.getReleasedBed().getStatus())) beds.free(c.getReleasedBed(), "AVAILABLE");
        c.setBedCleanedBy(perm.currentName());
        c.setBedCleanedAt(HisClock.now());
        activity.log(LOG, caseId, "Bed ready for the next patient", c.getReleasedBed().getBedNumber());
    }

    // ── Reading ───────────────────────────────────────────────────────────────

    /** The steps this discharge needs, worked out from the recorded facts rather than a stored status. */
    private List<Map<String, Object>> steps(DischargeCase c) { return steps(c, clearanceRepo.findByDischargeCaseIdOrderByIdAsc(c.getId())); }

    private static List<Map<String, Object>> steps(DischargeCase c, List<DischargeClearance> clearances) {
        String type = c.getDischargeType();
        boolean absconded = "ABSCONDED".equals(type), died = "EXPIRED".equals(type), referred = "TRANSFERRED".equals(type);
        List<Map<String, Object>> steps = new ArrayList<>();
        steps.add(step("ORDER", "Discharge ordered", c.getOrderedAt(), c.getOrderedBy()));
        steps.add(step("SUMMARY", died ? "Death summary approved" : "Summary approved", c.getSummaryApprovedAt(), c.getSummaryApprovedBy()));
        if (referred) steps.add(step("DETAILS", "Receiving hospital", c.getReferredTo() != null ? c.getOrderedAt() : null, c.getReferredTo()));
        if (died) steps.add(step("DETAILS", "Death details", c.getDeathAt(), c.getDeathCertificateNumber()));
        if (!absconded) {
            boolean all = clearances.stream().noneMatch(x -> "PENDING".equals(x.getStatus()));
            steps.add(step("CLEARANCE", "Department clearances",
                    all ? clearances.stream().map(DischargeClearance::getClearedAt).filter(Objects::nonNull).max(Comparator.naturalOrder()).orElse(null) : null,
                    clearances.stream().filter(x -> !"PENDING".equals(x.getStatus())).count() + " of " + clearances.size()));
            if (!died) steps.add(step("COUNSELLING", "Counselling", c.getCounselledAt(), c.getCounselledPerson()));
            steps.add(step("GATE_PASS", "Gate pass", c.getGatePassAt(), c.getGatePassNumber()));
        }
        steps.add(step("EXIT", absconded ? "Recorded as absconded" : died ? "Body handed over" : "Patient left", c.getExitedAt(), c.getExitedBy()));
        if (c.getAdmission().getBed() != null) steps.add(step("BED", "Bed cleaned", c.getBedCleanedAt(), c.getBedCleanedBy()));
        return steps;
    }

    private static Map<String, Object> step(String key, String label, LocalDateTime at, String detail) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("key", key);
        s.put("label", label);
        s.put("done", at != null);
        s.put("at", at);
        s.put("detail", detail);
        return s;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> worklist() {
        List<DischargeCase> cases = caseRepo.findAllByOrderByIdDesc();
        Map<Long, List<DischargeClearance>> clearances = cases.isEmpty() ? Map.of()
                : clearanceRepo.findByDischargeCaseIdInOrderById(cases.stream().map(DischargeCase::getId).toList()).stream()
                    .collect(Collectors.groupingBy(x -> x.getDischargeCase().getId()));
        return cases.stream().map(c -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("case", c);
            List<DischargeClearance> own = clearances.getOrDefault(c.getId(), List.of());
            row.put("steps", steps(c, own));
            row.put("pendingDepartments", own.stream()
                    .filter(x -> "PENDING".equals(x.getStatus())).map(DischargeClearance::getDepartment).toList());
            return row;
        }).toList();
    }

    /** Inpatients without a discharge order, for the "start discharge" list. */
    @Transactional(readOnly = true)
    public List<Admission> candidates() {
        Set<Long> started = caseRepo.findByStatusOrderById("IN_PROGRESS").stream().map(c -> c.getAdmission().getId()).collect(Collectors.toSet());
        return admissionRepo.findInHouse().stream().filter(a -> !started.contains(a.getId())).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> view(Long caseId) {
        DischargeCase c = find(caseId);
        Admission a = c.getAdmission();
        boolean running = "IN_PROGRESS".equals(c.getStatus());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("case", c);
        out.put("steps", steps(c));
        out.put("summary", summaryRepo.findByAdmissionId(a.getId()).orElse(null));
        out.put("clearances", clearanceRepo.findByDischargeCaseIdOrderByIdAsc(caseId).stream().map(x -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("clearance", x);
            row.put("pending", running ? pending(a, x.getDepartment()) : List.of());
            row.put("allowed", mayClear(x.getDepartment()));
            return row;
        }).toList());
        Bill bill = billRepo.findLiveByAdmission(a.getId()).stream().findFirst().orElse(null);
        if (bill != null) {
            Map<String, Object> b = new LinkedHashMap<>();
            b.put("id", bill.getId());
            b.put("billNumber", bill.getBillNumber());
            b.put("stage", bill.getStage());
            b.put("netAmount", bill.getNetAmount());
            b.put("insuranceAmount", Money.of(bill.getInsuranceAmount()));
            b.put("patientPaid", Money.of(bill.getPatientPaid()));
            b.put("patientBalance", Money.of(bill.getPatientBalance()));
            out.put("bill", b);
        }
        out.put("insuranceCaseId", insuranceRepo.findLiveByAdmission(a.getId()).stream().map(InsuranceCase::getId).findFirst().orElse(null));
        out.put("timeline", activity.timeline(LOG, caseId));
        return out;
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private List<IcuStay> icuStays(Admission a) {
        return icuStayRepo.findByAdmissionIdOrderByIdDesc(a.getId()).stream().filter(s -> s.getAdmittedAt() != null).toList();
    }

    private List<LabOrder> labs(Admission a) {
        return labRepo.findByPatientIdOrderByIdDesc(a.getPatient().getId()).stream().filter(o -> during(a, o.getCreatedDate())).toList();
    }

    private List<RadiologyOrder> scans(Admission a) {
        return radiologyRepo.findByPatientIdOrderByIdDesc(a.getPatient().getId()).stream().filter(o -> during(a, o.getCreatedDate())).toList();
    }

    private static boolean during(Admission a, LocalDateTime t) {
        return !t.isBefore(a.getAdmissionDate()) && (a.getDischargeDate() == null || !t.isAfter(a.getDischargeDate()));
    }

    private static boolean goesHome(DischargeCase c) { return Set.of("REGULAR", "AGAINST_MEDICAL_ADVICE").contains(c.getDischargeType()); }

    private DischargeCase find(Long id) { return caseRepo.findById(id).orElseThrow(() -> ApiException.notFound("Discharge")); }

    private DischargeCase locked(Long id) {
        DischargeCase c = find(id);
        return locks.patient(c.getAdmission().getPatient().getId(), c);
    }

    private DischargeCase open(Long id) {
        DischargeCase c = locked(id);
        if (!"IN_PROGRESS".equals(c.getStatus())) throw ApiException.conflict("This discharge is already " + c.getStatus().toLowerCase());
        return c;
    }

    private static String payerName(InsuranceCase c) { return c.getPayer() != null ? c.getPayer().getPayerName() : "the insurer"; }

    private static boolean blank(String s) { return s == null || s.isBlank(); }

    private static String join(String separator, String... parts) {
        return Arrays.stream(parts).filter(p -> !blank(p)).map(String::trim).collect(Collectors.joining(separator));
    }

    private static String label(String key) {
        if (Set.of("OT", "ICU").contains(key)) return key;
        String s = key.replace('_', ' ').toLowerCase();
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}
