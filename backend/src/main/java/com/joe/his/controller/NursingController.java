package com.joe.his.controller;

import com.joe.his.entity.nursing.*;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.nursing.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/nursing")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('NURSING_VIEW', 'IPD_VIEW')")
public class NursingController {

    private static final String WRITE = "@perm.has('NURSING_CREATE', 'NURSING_EDIT')";

    private final AdmissionRepository admissionRepo;
    private final NursePatientReceptionRepository receptionRepo;
    private final PatientIdentityVerificationRepository verificationRepo;
    private final NursingCarePlanRepository carePlanRepo;
    private final FluidIntakeOutputRepository fluidRepo;
    private final PainAssessmentRepository painRepo;
    private final NursingProcedureRepository procedureRepo;
    private final NursingObservationNoteRepository obsNoteRepo;
    private final AbnormalFindingEscalationRepository escalationRepo;
    private final ShiftHandoverRepository handoverRepo;

    // ── Patient Reception ─────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/reception")
    public ResponseEntity<?> getReception(@PathVariable Long admissionId) {
        return ResponseEntity.ok(receptionRepo.findByAdmissionIdOrderById(admissionId));
    }

    @PostMapping("/{admissionId}/reception")
    @PreAuthorize("@perm.has('IPD_CREATE', 'IPD_EDIT', 'NURSING_CREATE', 'NURSING_EDIT', 'EMR_CREATE', 'EMR_EDIT')")
    public ResponseEntity<?> saveReception(@PathVariable Long admissionId,
                                           @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            NursePatientReception r = new NursePatientReception();
            r.setAdmission(admission);
            r.setReceivedDateTime(body.get("receivedDateTime") != null
                    ? LocalDateTime.parse(body.get("receivedDateTime").toString()) : LocalDateTime.now());
            r.setReceivedBy(str(body, "receivedBy"));
            r.setSourceLocation(str(body, "sourceLocation"));
            r.setPatientConditionOnArrival(str(body, "patientConditionOnArrival"));
            r.setBelongingsReceived(bool(body, "belongingsReceived"));
            r.setAttenderName(str(body, "attenderName"));
            r.setAttenderRelation(str(body, "attenderRelation"));
            r.setAttenderPhone(str(body, "attenderPhone"));
            r.setHandoverNotes(str(body, "handoverNotes"));
            return ResponseEntity.ok(receptionRepo.save(r));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Identity Verification ─────────────────────────────────────────────────

    @GetMapping("/{admissionId}/verification")
    public ResponseEntity<?> getVerification(@PathVariable Long admissionId) {
        return ResponseEntity.ok(verificationRepo.findByAdmissionIdOrderByVerifiedDateTimeDescIdDesc(admissionId));
    }

    @PostMapping("/{admissionId}/verification")
    @PreAuthorize(WRITE)
    public ResponseEntity<?> saveVerification(@PathVariable Long admissionId,
                                              @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            PatientIdentityVerification v = new PatientIdentityVerification();
            v.setAdmission(admission);
            v.setPatientNameVerified(bool(body, "patientNameVerified"));
            v.setMrnVerified(bool(body, "mrnVerified"));
            v.setWristbandChecked(bool(body, "wristbandChecked"));
            v.setAllergyAlertChecked(bool(body, "allergyAlertChecked"));
            v.setBedVerified(bool(body, "bedVerified"));
            v.setVerifiedBy(str(body, "verifiedBy"));
            v.setVerifiedDateTime(body.get("verifiedDateTime") != null
                    ? LocalDateTime.parse(body.get("verifiedDateTime").toString()) : LocalDateTime.now());
            v.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(verificationRepo.save(v));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Care Plan ─────────────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/care-plan")
    public ResponseEntity<?> getCarePlan(@PathVariable Long admissionId) {
        return ResponseEntity.ok(carePlanRepo.findByAdmissionIdOrderByCreatedDateTimeDescIdDesc(admissionId));
    }

    @PostMapping("/{admissionId}/care-plan")
    @PreAuthorize(WRITE)
    public ResponseEntity<?> saveCarePlan(@PathVariable Long admissionId,
                                          @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            NursingCarePlan cp = new NursingCarePlan();
            cp.setAdmission(admission);
            cp.setNursingDiagnosis(str(body, "nursingDiagnosis"));
            cp.setGoals(str(body, "goals"));
            cp.setInterventions(str(body, "interventions"));
            cp.setMonitoringFrequency(str(body, "monitoringFrequency"));
            cp.setPrecautions(str(body, "precautions"));
            cp.setSpecialInstructions(str(body, "specialInstructions"));
            cp.setCreatedBy(str(body, "createdBy"));
            cp.setCreatedDateTime(LocalDateTime.now());
            cp.setStatus(str(body, "status") != null ? str(body, "status") : "ACTIVE");
            return ResponseEntity.ok(carePlanRepo.save(cp));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Fluid I/O ─────────────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/fluid-io")
    public ResponseEntity<?> getFluidIO(@PathVariable Long admissionId,
                                        @RequestParam(required = false) String type) {
        List<FluidIntakeOutput> list = (type != null && !type.isBlank())
                ? fluidRepo.findByAdmissionIdAndIoTypeOrderByRecordedDateTimeDescIdDesc(admissionId, type)
                : fluidRepo.findByAdmissionIdOrderByRecordedDateTimeDescIdDesc(admissionId);
        return ResponseEntity.ok(list);
    }

    @PostMapping("/{admissionId}/fluid-io")
    @PreAuthorize(WRITE)
    public ResponseEntity<?> saveFluidIO(@PathVariable Long admissionId,
                                         @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            FluidIntakeOutput f = new FluidIntakeOutput();
            f.setAdmission(admission);
            f.setRecordedDateTime(body.get("recordedDateTime") != null
                    ? LocalDateTime.parse(body.get("recordedDateTime").toString()) : LocalDateTime.now());
            f.setIoType(str(body, "ioType"));
            f.setCategory(str(body, "category"));
            f.setVolume(dbl(body, "volume"));
            f.setUnit(str(body, "unit") != null ? str(body, "unit") : "mL");
            f.setRouteOrSource(str(body, "routeOrSource"));
            f.setRecordedBy(str(body, "recordedBy"));
            f.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(fluidRepo.save(f));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Pain Assessment ───────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/pain")
    public ResponseEntity<?> getPainAssessments(@PathVariable Long admissionId) {
        return ResponseEntity.ok(painRepo.findByAdmissionIdOrderByAssessmentDateTimeDescIdDesc(admissionId));
    }

    @PostMapping("/{admissionId}/pain")
    @PreAuthorize(WRITE)
    public ResponseEntity<?> savePainAssessment(@PathVariable Long admissionId,
                                                @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            PainAssessment p = new PainAssessment();
            p.setAdmission(admission);
            p.setAssessmentDateTime(body.get("assessmentDateTime") != null
                    ? LocalDateTime.parse(body.get("assessmentDateTime").toString()) : LocalDateTime.now());
            p.setPainScore(num(body, "painScore"));
            p.setPainLocation(str(body, "painLocation"));
            p.setPainType(str(body, "painType"));
            p.setSeverity(str(body, "severity"));
            p.setPainTrigger(str(body, "painTrigger"));
            p.setReliefMeasuresGiven(str(body, "reliefMeasuresGiven"));
            p.setResponseToTreatment(str(body, "responseToTreatment"));
            p.setRecordedBy(str(body, "recordedBy"));
            return ResponseEntity.ok(painRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Nursing Procedures ────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/procedures")
    public ResponseEntity<?> getProcedures(@PathVariable Long admissionId) {
        return ResponseEntity.ok(procedureRepo.findByAdmissionIdOrderByProcedureDateTimeDescIdDesc(admissionId));
    }

    @PostMapping("/{admissionId}/procedures")
    @PreAuthorize(WRITE)
    public ResponseEntity<?> saveProcedure(@PathVariable Long admissionId,
                                           @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            NursingProcedure p = new NursingProcedure();
            p.setAdmission(admission);
            p.setProcedureName(str(body, "procedureName"));
            p.setProcedureDateTime(body.get("procedureDateTime") != null
                    ? LocalDateTime.parse(body.get("procedureDateTime").toString()) : LocalDateTime.now());
            p.setPerformedBy(str(body, "performedBy"));
            p.setProcedureStatus(str(body, "procedureStatus") != null ? str(body, "procedureStatus") : "COMPLETED");
            p.setObservations(str(body, "observations"));
            p.setComplications(str(body, "complications"));
            p.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(procedureRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Observation Notes ─────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/obs-notes")
    public ResponseEntity<?> getObsNotes(@PathVariable Long admissionId) {
        return ResponseEntity.ok(obsNoteRepo.findByAdmissionIdOrderByNoteDateTimeDescIdDesc(admissionId));
    }

    @PostMapping("/{admissionId}/obs-notes")
    @PreAuthorize(WRITE)
    public ResponseEntity<?> saveObsNote(@PathVariable Long admissionId,
                                         @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            NursingObservationNote n = new NursingObservationNote();
            n.setAdmission(admission);
            n.setNoteDateTime(LocalDateTime.now());
            n.setShift(str(body, "shift"));
            n.setEnteredBy(str(body, "enteredBy"));
            n.setPatientCondition(str(body, "patientCondition"));
            n.setObservation(str(body, "observation"));
            n.setInterventionDone(str(body, "interventionDone"));
            n.setDoctorInformed(bool(body, "doctorInformed"));
            n.setDoctorName(str(body, "doctorName"));
            n.setDoctorInformedTime(body.get("doctorInformedTime") != null
                    ? LocalDateTime.parse(body.get("doctorInformedTime").toString()) : null);
            n.setPlanFollowUp(str(body, "planFollowUp"));
            return ResponseEntity.ok(obsNoteRepo.save(n));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Escalations ───────────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/escalations")
    public ResponseEntity<?> getEscalations(@PathVariable Long admissionId) {
        return ResponseEntity.ok(escalationRepo.findByAdmissionIdOrderByEscalationDateTimeDescIdDesc(admissionId));
    }

    @PostMapping("/{admissionId}/escalations")
    @PreAuthorize(WRITE)
    public ResponseEntity<?> saveEscalation(@PathVariable Long admissionId,
                                            @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            AbnormalFindingEscalation e = new AbnormalFindingEscalation();
            e.setAdmission(admission);
            e.setEscalationDateTime(LocalDateTime.now());
            e.setTriggerType(str(body, "triggerType"));
            e.setCriticalFinding(str(body, "criticalFinding"));
            e.setDoctorNotified(str(body, "doctorNotified"));
            e.setNotificationTime(body.get("notificationTime") != null
                    ? LocalDateTime.parse(body.get("notificationTime").toString()) : null);
            e.setActionTaken(str(body, "actionTaken"));
            e.setAcknowledgedBy(str(body, "acknowledgedBy"));
            e.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(escalationRepo.save(e));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Shift Handover ────────────────────────────────────────────────────────

    @GetMapping("/{admissionId}/handover")
    public ResponseEntity<?> getHandovers(@PathVariable Long admissionId) {
        return ResponseEntity.ok(handoverRepo.findByAdmissionIdOrderByHandoverDateTimeDescIdDesc(admissionId));
    }

    @PostMapping("/{admissionId}/handover")
    @PreAuthorize(WRITE)
    public ResponseEntity<?> saveHandover(@PathVariable Long admissionId,
                                          @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admissionId).map(admission -> {
            ShiftHandover h = new ShiftHandover();
            h.setAdmission(admission);
            h.setOutgoingNurse(str(body, "outgoingNurse"));
            h.setIncomingNurse(str(body, "incomingNurse"));
            h.setShiftDate(body.get("shiftDate") != null
                    ? LocalDate.parse(body.get("shiftDate").toString()) : LocalDate.now());
            h.setShiftTime(str(body, "shiftTime"));
            h.setHandoverDateTime(LocalDateTime.now());
            h.setPatientCondition(str(body, "patientCondition"));
            h.setPendingTasks(str(body, "pendingTasks"));
            h.setPendingMedications(str(body, "pendingMedications"));
            h.setPendingInvestigations(str(body, "pendingInvestigations"));
            h.setSpecialInstructions(str(body, "specialInstructions"));
            h.setHandoverNotes(str(body, "handoverNotes"));
            return ResponseEntity.ok(handoverRepo.save(h));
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
