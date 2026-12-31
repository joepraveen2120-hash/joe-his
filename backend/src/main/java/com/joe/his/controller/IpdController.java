package com.joe.his.controller;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.ipd.*;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.BedRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.ipd.*;
import com.joe.his.service.AfterDischargeService;
import com.joe.his.service.Locks;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ipd")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('IPD_VIEW', 'NURSING_VIEW')")
public class IpdController {

    /** Doctors and nurses usually only have the IPD view: they write with the rights of their own work, records or nursing. */
    private static final String WARD = "@perm.has('IPD_CREATE', 'IPD_EDIT', 'NURSING_CREATE', 'NURSING_EDIT', 'EMR_CREATE', 'EMR_EDIT')";
    private static final String DOCTOR = "@perm.has('IPD_CREATE', 'IPD_EDIT', 'EMR_CREATE', 'EMR_EDIT')";

    private final AdmissionRepository admissionRepo;
    private final DoctorRepository doctorRepo;
    private final IpdVitalsRepository vitalsRepo;
    private final NursingAssessmentRepository nursingRepo;
    private final DoctorRoundRepository roundRepo;
    private final ProgressNoteRepository noteRepo;
    private final MedicationAdministrationRepository marRepo;
    private final DischargeSummaryRepository dischargeSummaryRepo;
    private final BedRepository bedRepo;
    private final AfterDischargeService afterDischargeService;
    private final Locks locks;

    // ── Vitals ────────────────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/vitals")
    public ResponseEntity<?> getVitals(@PathVariable Long admissionId) {
        List<IpdVitals> list = vitalsRepo.findByAdmissionIdOrderByRecordedAtDescIdDesc(admissionId);
        return ResponseEntity.ok(list);
    }

    @PostMapping("/{admissionId}/vitals")
    @PreAuthorize(WARD)
    public ResponseEntity<?> createVitals(@PathVariable Long admissionId,
                                          @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            IpdVitals v = new IpdVitals();
            v.setAdmission(admission);
            v.setRecordedAt(LocalDateTime.now());
            v.setRecordedBy(str(body, "recordedBy"));
            v.setTemperature(dbl(body, "temperature"));
            v.setPulse(num(body, "pulse"));
            v.setRespiratoryRate(num(body, "respiratoryRate"));
            v.setBloodPressureSystolic(num(body, "bloodPressureSystolic"));
            v.setBloodPressureDiastolic(num(body, "bloodPressureDiastolic"));
            v.setSpo2(dbl(body, "spo2"));
            v.setPainScore(num(body, "painScore"));
            v.setBloodSugar(dbl(body, "bloodSugar"));
            v.setWeight(dbl(body, "weight"));
            v.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(vitalsRepo.save(v));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Nursing Assessment ────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/nursing-assessment")
    public ResponseEntity<?> getNursingAssessments(@PathVariable Long admissionId) {
        return ResponseEntity.ok(nursingRepo.findByAdmissionIdOrderById(admissionId));
    }

    @PostMapping("/{admissionId}/nursing-assessment")
    @PreAuthorize(WARD)
    public ResponseEntity<?> createNursingAssessment(@PathVariable Long admissionId,
                                                     @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            NursingAssessment na = new NursingAssessment();
            na.setAdmission(admission);
            na.setAssessedAt(LocalDateTime.now());
            na.setNurseName(str(body, "nurseName"));
            na.setTemperature(dbl(body, "temperature"));
            na.setPulse(num(body, "pulse"));
            na.setRespiratoryRate(num(body, "respiratoryRate"));
            na.setBloodPressure(str(body, "bloodPressure"));
            na.setSpo2(dbl(body, "spo2"));
            na.setPainScore(num(body, "painScore"));
            na.setHeight(dbl(body, "height"));
            na.setWeight(dbl(body, "weight"));
            na.setBmi(dbl(body, "bmi"));
            na.setAllergyConfirmed(bool(body, "allergyConfirmed"));
            na.setAllergyDetails(str(body, "allergyDetails"));
            na.setFallRiskScore(num(body, "fallRiskScore"));
            na.setBradenScore(num(body, "bradenScore"));
            na.setDietType(str(body, "dietType"));
            na.setMobilityStatus(str(body, "mobilityStatus"));
            na.setIsolationStatus(str(body, "isolationStatus"));
            na.setIvLinePresent(bool(body, "ivLinePresent"));
            na.setCatheterPresent(bool(body, "catheterPresent"));
            na.setDrainPresent(bool(body, "drainPresent"));
            na.setPatientCondition(str(body, "patientCondition"));
            na.setSourceLocation(str(body, "sourceLocation"));
            na.setAttendantName(str(body, "attendantName"));
            na.setAttendantRelation(str(body, "attendantRelation"));
            na.setAttendantPhone(str(body, "attendantPhone"));
            na.setHandoverNotes(str(body, "handoverNotes"));
            na.setNursingNotes(str(body, "nursingNotes"));
            String status = str(body, "status");
            na.setStatus(status != null ? status : "COMPLETED");
            return ResponseEntity.ok(nursingRepo.save(na));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Doctor Rounds ─────────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/rounds")
    public ResponseEntity<?> getRounds(@PathVariable Long admissionId) {
        return ResponseEntity.ok(roundRepo.findByAdmissionIdOrderByRoundAtDescIdDesc(admissionId));
    }

    @PostMapping("/{admissionId}/rounds")
    @PreAuthorize(DOCTOR)
    public ResponseEntity<?> createRound(@PathVariable Long admissionId,
                                         @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            DoctorRound r = new DoctorRound();
            r.setAdmission(admission);
            r.setRoundAt(LocalDateTime.now());
            r.setRoundType(str(body, "roundType"));
            r.setChiefComplaint(str(body, "chiefComplaint"));
            r.setClinicalFindings(str(body, "clinicalFindings"));
            r.setAssessment(str(body, "assessment"));
            r.setPlan(str(body, "plan"));
            r.setMedicationChanges(str(body, "medicationChanges"));
            r.setNewOrders(str(body, "newOrders"));
            r.setDischargePlan(str(body, "dischargePlan"));
            r.setTransferPlan(str(body, "transferPlan"));
            if (body.get("doctorId") != null) {
                doctorRepo.findById(Long.valueOf(body.get("doctorId").toString()))
                        .ifPresent(r::setDoctor);
            }
            return ResponseEntity.ok(roundRepo.save(r));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Progress Notes ────────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/notes")
    public ResponseEntity<?> getNotes(@PathVariable Long admissionId,
                                      @RequestParam(required = false) String type) {
        List<ProgressNote> list = (type != null && !type.isBlank())
                ? noteRepo.findByAdmissionIdAndNoteTypeOrderById(admissionId, type)
                : noteRepo.findByAdmissionIdOrderByNoteAtDescIdDesc(admissionId);
        return ResponseEntity.ok(list);
    }

    @PostMapping("/{admissionId}/notes")
    @PreAuthorize(WARD)
    public ResponseEntity<?> createNote(@PathVariable Long admissionId,
                                        @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            ProgressNote n = new ProgressNote();
            n.setAdmission(admission);
            n.setNoteAt(LocalDateTime.now());
            n.setNoteType(str(body, "noteType"));
            n.setEnteredBy(str(body, "enteredBy"));
            n.setSubjective(str(body, "subjective"));
            n.setObjective(str(body, "objective"));
            n.setAssessment(str(body, "assessment"));
            n.setPlan(str(body, "plan"));
            return ResponseEntity.ok(noteRepo.save(n));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Medication Administration Record (MAR) ────────────────────────────────

    @GetMapping("/{admissionId}/mar")
    public ResponseEntity<?> getMAR(@PathVariable Long admissionId,
                                    @RequestParam(required = false) String status) {
        List<MedicationAdministration> list = (status != null && !status.isBlank())
                ? marRepo.findByAdmissionIdAndStatusOrderById(admissionId, status)
                : marRepo.findByAdmissionIdOrderById(admissionId);
        return ResponseEntity.ok(list);
    }

    @PostMapping("/{admissionId}/mar")
    @PreAuthorize(WARD)
    public ResponseEntity<?> createMAR(@PathVariable Long admissionId,
                                       @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            MedicationAdministration m = new MedicationAdministration();
            m.setAdmission(admission);
            m.setMedicationName(str(body, "medicationName"));
            m.setDose(str(body, "dose"));
            m.setRoute(str(body, "route"));
            m.setScheduledTime(body.get("scheduledTime") != null
                    ? LocalDateTime.parse(body.get("scheduledTime").toString()) : LocalDateTime.now());
            m.setAdministeredTime(body.get("administeredTime") != null
                    ? LocalDateTime.parse(body.get("administeredTime").toString()) : null);
            m.setAdministeredBy(str(body, "administeredBy"));
            m.setStatus(str(body, "status") != null ? str(body, "status") : "DUE");
            m.setReasonIfMissed(str(body, "reasonIfMissed"));
            m.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(marRepo.save(m));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/mar/{id}")
    @PreAuthorize(WARD)
    public ResponseEntity<?> updateMAR(@PathVariable Long id,
                                       @RequestBody Map<String, Object> body) {
        return marRepo.findById(id).map(m -> {
            if (body.get("status") != null) m.setStatus(body.get("status").toString());
            if (body.get("administeredBy") != null) m.setAdministeredBy(body.get("administeredBy").toString());
            if (body.get("administeredTime") != null)
                m.setAdministeredTime(LocalDateTime.parse(body.get("administeredTime").toString()));
            else if ("ADMINISTERED".equals(m.getStatus()) && m.getAdministeredTime() == null)
                m.setAdministeredTime(LocalDateTime.now());
            if (body.get("reasonIfMissed") != null) m.setReasonIfMissed(body.get("reasonIfMissed").toString());
            if (body.get("remarks") != null) m.setRemarks(body.get("remarks").toString());
            return ResponseEntity.ok(marRepo.save(m));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Summary ───────────────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/summary")
    public ResponseEntity<?> getSummary(@PathVariable Long admissionId) {
        return admissionRepo.findById(admissionId).map(admission -> {
            List<IpdVitals> vitalsList = vitalsRepo.findByAdmissionIdOrderByRecordedAtDescIdDesc(admissionId);
            List<NursingAssessment> nursingList = nursingRepo.findByAdmissionIdOrderById(admissionId);
            List<DoctorRound> roundsList = roundRepo.findByAdmissionIdOrderByRoundAtDescIdDesc(admissionId);
            List<ProgressNote> notesList = noteRepo.findByAdmissionIdOrderByNoteAtDescIdDesc(admissionId);
            List<MedicationAdministration> pendingMAR = marRepo.findByAdmissionIdAndStatusOrderById(admissionId, "DUE");

            Map<String, Object> summary = new HashMap<>();
            summary.put("admission", admission);
            summary.put("latestVitals", vitalsList.isEmpty() ? null : vitalsList.get(0));
            summary.put("vitalsCount", vitalsList.size());
            summary.put("nursingAssessmentCount", nursingList.size());
            summary.put("roundsCount", roundsList.size());
            summary.put("notesCount", notesList.size());
            summary.put("marPendingCount", pendingMAR.size());
            return ResponseEntity.ok(summary);
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Discharge Summary ─────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/discharge-summary")
    public ResponseEntity<?> getDischargeSummary(@PathVariable Long admissionId) {
        return dischargeSummaryRepo.findByAdmissionId(admissionId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.noContent().build()); // not written yet: that is no error
    }

    @PostMapping("/{admissionId}/discharge-summary")
    @PreAuthorize(DOCTOR)
    @Transactional
    public ResponseEntity<?> saveDischargeSummary(@PathVariable Long admissionId,
                                                   @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            locks.patient(admission.getPatient().getId(), admission);
            // Prevent double-discharge
            if (admission.getStatus() == Admission.Status.DISCHARGED) {
                DischargeSummary existing = dischargeSummaryRepo.findByAdmissionId(admissionId).orElse(null);
                if (existing != null) return ResponseEntity.ok((Object) Map.of(
                        "dischargeSummary", existing,
                        "message", "Already discharged"));
            }

            afterDischargeService.requireNoOpenCase(admission);

            // Build or update summary record
            DischargeSummary ds = dischargeSummaryRepo.findByAdmissionId(admissionId)
                    .orElse(new DischargeSummary());
            ds.setAdmission(admission);
            ds.setDischargedAt(LocalDateTime.now());
            ds.setDischargeType(str(body, "dischargeType"));
            ds.setConditionAtDischarge(str(body, "conditionAtDischarge"));
            ds.setChiefPresentingComplaints(str(body, "chiefPresentingComplaints"));
            ds.setHospitalCourse(str(body, "hospitalCourse"));
            ds.setFinalDiagnosis(str(body, "finalDiagnosis"));
            ds.setIcd10Code(str(body, "icd10Code"));
            ds.setSignificantFindings(str(body, "significantFindings"));
            ds.setProceduresPerformed(str(body, "proceduresPerformed"));
            ds.setMedicationsOnDischarge(str(body, "medicationsOnDischarge"));
            ds.setFollowUpInstructions(str(body, "followUpInstructions"));
            ds.setDietaryAdvice(str(body, "dietaryAdvice"));
            ds.setActivityRestrictions(str(body, "activityRestrictions"));
            ds.setReturnToHospitalWarnings(str(body, "returnToHospitalWarnings"));
            if (body.get("followUpDate") != null && !body.get("followUpDate").toString().isBlank())
                ds.setFollowUpDate(LocalDate.parse(body.get("followUpDate").toString()));
            ds.setAdditionalNotes(str(body, "additionalNotes"));
            ds.setGeneratedBy(str(body, "generatedBy"));
            DischargeSummary saved = dischargeSummaryRepo.save(ds);

            // Mark admission DISCHARGED
            admission.setStatus(Admission.Status.DISCHARGED);
            admission.setDischargeDate(LocalDateTime.now());
            String dischargeType = str(body, "dischargeType");
            if (dischargeType != null) admission.setDischargeType(dischargeType);
            String finalDx = str(body, "finalDiagnosis");
            if (finalDx != null) admission.setFinalDiagnosis(finalDx);
            admissionRepo.save(admission);

            // Free the bed
            if (admission.getBed() != null) {
                bedRepo.findById(admission.getBed().getId()).ifPresent(bed -> {
                    bed.setStatus("AVAILABLE");
                    bedRepo.save(bed);
                });
            }

            afterDischargeService.run(admission, false);

            return ResponseEntity.ok((Object) Map.of(
                    "dischargeSummary", saved,
                    "admissionStatus", "DISCHARGED",
                    "message", "Patient discharged successfully"
            ));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private String str(Map<String, Object> m, String k) {
        return m.get(k) != null ? m.get(k).toString() : null;
    }

    private Integer num(Map<String, Object> m, String k) {
        Object v = m.get(k);
        if (v == null || v.toString().isBlank()) return null;
        try { return Integer.valueOf(v.toString()); } catch (NumberFormatException e) { return null; }
    }

    private Double dbl(Map<String, Object> m, String k) {
        Object v = m.get(k);
        if (v == null || v.toString().isBlank()) return null;
        try { return Double.valueOf(v.toString()); } catch (NumberFormatException e) { return null; }
    }

    private Boolean bool(Map<String, Object> m, String k) {
        Object v = m.get(k);
        if (v == null) return null;
        if (v instanceof Boolean) return (Boolean) v;
        return Boolean.valueOf(v.toString());
    }
}
