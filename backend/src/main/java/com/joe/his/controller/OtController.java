package com.joe.his.controller;

import com.joe.his.entity.ot.*;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.ot.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api/ot")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class OtController {

    private final AdmissionRepository admissionRepo;
    private final OtSurgeryRequestRepository requestRepo;
    private final OtScheduleRepository scheduleRepo;
    private final OtBookingRepository bookingRepo;
    private final OtPreOpAssessmentRepository preOpRepo;
    private final OtPreAnesthesiaRepository preAnesthesiaRepo;
    private final OtConsentRepository consentRepo;
    private final OtPatientPreparationRepository prepRepo;
    private final OtPatientShiftRepository shiftRepo;
    private final OtSafetyChecklistRepository checklistRepo;
    private final OtAnesthesiaRepository anesthesiaRepo;
    private final OtProcedureRepository procedureRepo;
    private final OtImplantConsumableRepository implantRepo;
    private final OtRecoveryRepository recoveryRepo;
    private final OtPostAnesthesiaRepository postAnesthesiaRepo;
    private final OtReturnTransferRepository returnRepo;
    private final OtOperativeNoteRepository opNoteRepo;
    private final OtBillingRepository billingRepo;

    // ── Surgery List (all requests) ───────────────────────────────────────────
    @GetMapping("/requests")
    public ResponseEntity<?> getAllRequests() {
        return ResponseEntity.ok(requestRepo.findAllByOrderByCreatedDateDesc());
    }

    // ── Surgery Request ───────────────────────────────────────────────────────
    @GetMapping("/{admId}/request")
    public ResponseEntity<?> getRequests(@PathVariable Long admId) {
        return ResponseEntity.ok(requestRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/request")
    public ResponseEntity<?> createRequest(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtSurgeryRequest r = new OtSurgeryRequest();
            r.setAdmission(adm);
            r.setRequestNumber("OTR-" + System.currentTimeMillis());
            r.setProposedProcedure(str(body, "proposedProcedure"));
            r.setSurgeryType(str(body, "surgeryType"));
            r.setRequestingDoctor(str(body, "requestingDoctor"));
            r.setSurgeonName(str(body, "surgeonName"));
            r.setAnesthesiologistName(str(body, "anesthesiologistName"));
            r.setPriority(str(body, "priority"));
            r.setRequestDate(date(body, "requestDate"));
            r.setSpecialRequirements(str(body, "specialRequirements"));
            r.setStatus(str(body, "status") != null ? str(body, "status") : "PENDING");
            r.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(requestRepo.save(r));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/request/{id}")
    public ResponseEntity<?> updateRequest(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return requestRepo.findById(id).map(r -> {
            if (body.containsKey("status")) r.setStatus(str(body, "status"));
            if (body.containsKey("remarks")) r.setRemarks(str(body, "remarks"));
            if (body.containsKey("proposedProcedure")) r.setProposedProcedure(str(body, "proposedProcedure"));
            if (body.containsKey("priority")) r.setPriority(str(body, "priority"));
            return ResponseEntity.ok(requestRepo.save(r));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Schedule ──────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/schedule")
    public ResponseEntity<?> getSchedule(@PathVariable Long admId) {
        return ResponseEntity.ok(scheduleRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/schedule")
    public ResponseEntity<?> createSchedule(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtSchedule s = new OtSchedule();
            s.setAdmission(adm);
            s.setOtCoordinator(str(body, "otCoordinator"));
            s.setRequestedDate(date(body, "requestedDate"));
            s.setScheduledDate(date(body, "scheduledDate"));
            s.setOtRoom(str(body, "otRoom"));
            s.setEstimatedDurationMinutes(num(body, "estimatedDurationMinutes"));
            s.setPriority(str(body, "priority"));
            s.setStatus(str(body, "status") != null ? str(body, "status") : "SCHEDULED");
            s.setOtAvailabilityConfirmed(bool(body, "otAvailabilityConfirmed"));
            s.setSurgeonAvailabilityConfirmed(bool(body, "surgeonAvailabilityConfirmed"));
            s.setAnesthetistAvailabilityConfirmed(bool(body, "anesthetistAvailabilityConfirmed"));
            s.setEquipmentAvailabilityConfirmed(bool(body, "equipmentAvailabilityConfirmed"));
            s.setImplantAvailabilityConfirmed(bool(body, "implantAvailabilityConfirmed"));
            s.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(scheduleRepo.save(s));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Booking ───────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/booking")
    public ResponseEntity<?> getBooking(@PathVariable Long admId) {
        return ResponseEntity.ok(bookingRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/booking")
    public ResponseEntity<?> createBooking(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtBooking b = new OtBooking();
            b.setAdmission(adm);
            b.setOtRoom(str(body, "otRoom"));
            b.setTableNumber(str(body, "tableNumber"));
            b.setStartTime(dt(body, "startTime"));
            b.setEndTime(dt(body, "endTime"));
            b.setBookedBy(str(body, "bookedBy"));
            b.setStatus(str(body, "status") != null ? str(body, "status") : "BOOKED");
            b.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(bookingRepo.save(b));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/booking/{id}")
    public ResponseEntity<?> updateBooking(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return bookingRepo.findById(id).map(b -> {
            if (body.containsKey("status")) b.setStatus(str(body, "status"));
            if (body.containsKey("otRoom")) b.setOtRoom(str(body, "otRoom"));
            if (body.containsKey("startTime")) b.setStartTime(dt(body, "startTime"));
            if (body.containsKey("endTime")) b.setEndTime(dt(body, "endTime"));
            return ResponseEntity.ok(bookingRepo.save(b));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Pre-Op Assessment ─────────────────────────────────────────────────────
    @GetMapping("/{admId}/pre-op-assessment")
    public ResponseEntity<?> getPreOp(@PathVariable Long admId) {
        return ResponseEntity.ok(preOpRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/pre-op-assessment")
    public ResponseEntity<?> createPreOp(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtPreOpAssessment a = new OtPreOpAssessment();
            a.setAdmission(adm);
            a.setAssessmentDate(date(body, "assessmentDate"));
            a.setWeight(dbl(body, "weight"));
            a.setHeight(dbl(body, "height"));
            a.setTemperature(dbl(body, "temperature"));
            a.setPulse(num(body, "pulse"));
            a.setBloodPressure(str(body, "bloodPressure"));
            a.setSpo2(num(body, "spo2"));
            a.setRespiratoryRate(num(body, "respiratoryRate"));
            a.setBloodGroup(str(body, "bloodGroup"));
            a.setAllergies(str(body, "allergies"));
            a.setDiagnosis(str(body, "diagnosis"));
            a.setLabClearance(bool(body, "labClearance"));
            a.setLabClearanceRemarks(str(body, "labClearanceRemarks"));
            a.setRadiologyClearance(bool(body, "radiologyClearance"));
            a.setRadiologyClearanceRemarks(str(body, "radiologyClearanceRemarks"));
            a.setFastingConfirmed(bool(body, "fastingConfirmed"));
            a.setBloodAvailable(bool(body, "bloodAvailable"));
            a.setFitnessRemarks(str(body, "fitnessRemarks"));
            a.setAssessedBy(str(body, "assessedBy"));
            return ResponseEntity.ok(preOpRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Pre-Anesthesia ────────────────────────────────────────────────────────
    @GetMapping("/{admId}/pre-anesthesia")
    public ResponseEntity<?> getPreAnesthesia(@PathVariable Long admId) {
        return ResponseEntity.ok(preAnesthesiaRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/pre-anesthesia")
    public ResponseEntity<?> createPreAnesthesia(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtPreAnesthesia p = new OtPreAnesthesia();
            p.setAdmission(adm);
            p.setAnesthesiologist(str(body, "anesthesiologist"));
            p.setAsaClassification(str(body, "asaClassification"));
            p.setAirwayAssessment(str(body, "airwayAssessment"));
            p.setPreviousAnesthesiaHistory(str(body, "previousAnesthesiaHistory"));
            p.setDrugAllergies(str(body, "drugAllergies"));
            p.setMedicalHistory(str(body, "medicalHistory"));
            p.setFastingStatus(str(body, "fastingStatus"));
            p.setAnesthesiaPlan(str(body, "anesthesiaPlan"));
            p.setFitnessStatus(str(body, "fitnessStatus"));
            p.setFitnessRemarks(str(body, "fitnessRemarks"));
            return ResponseEntity.ok(preAnesthesiaRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Consent ───────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/consent")
    public ResponseEntity<?> getConsents(@PathVariable Long admId) {
        return ResponseEntity.ok(consentRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/consent")
    public ResponseEntity<?> createConsent(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtConsent c = new OtConsent();
            c.setAdmission(adm);
            c.setConsentType(str(body, "consentType"));
            c.setSignedBy(str(body, "signedBy"));
            c.setRelationship(str(body, "relationship"));
            c.setWitness(str(body, "witness"));
            c.setConsentDate(date(body, "consentDate"));
            c.setVerifiedBy(str(body, "verifiedBy"));
            c.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(consentRepo.save(c));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Patient Preparation ───────────────────────────────────────────────────
    @GetMapping("/{admId}/preparation")
    public ResponseEntity<?> getPreparation(@PathVariable Long admId) {
        return ResponseEntity.ok(prepRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/preparation")
    public ResponseEntity<?> createPreparation(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtPatientPreparation p = new OtPatientPreparation();
            p.setAdmission(adm);
            p.setIvLineInserted(bool(body, "ivLineInserted"));
            p.setSiteMarked(bool(body, "siteMarked"));
            p.setSkinPrepared(bool(body, "skinPrepared"));
            p.setHairRemoved(bool(body, "hairRemoved"));
            p.setAntibioticsGiven(bool(body, "antibioticsGiven"));
            p.setFoleyInserted(bool(body, "foleyInserted"));
            p.setNasogastricInserted(bool(body, "nasogastricInserted"));
            p.setPremedGiven(bool(body, "premedGiven"));
            p.setJewelryRemoved(bool(body, "jewelryRemoved"));
            p.setNailPolishRemoved(bool(body, "nailPolishRemoved"));
            p.setIdentificationBandVerified(bool(body, "identificationBandVerified"));
            p.setChecklistNotes(str(body, "checklistNotes"));
            p.setCompletedBy(str(body, "completedBy"));
            p.setCompletedTime(dt(body, "completedTime"));
            return ResponseEntity.ok(prepRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Patient Shift ─────────────────────────────────────────────────────────
    @GetMapping("/{admId}/patient-shift")
    public ResponseEntity<?> getShift(@PathVariable Long admId) {
        return ResponseEntity.ok(shiftRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/patient-shift")
    public ResponseEntity<?> createShift(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtPatientShift s = new OtPatientShift();
            s.setAdmission(adm);
            s.setShiftTime(dt(body, "shiftTime"));
            s.setTransportStaff(str(body, "transportStaff"));
            s.setFromWard(str(body, "fromWard"));
            s.setToOtRoom(str(body, "toOtRoom"));
            s.setPatientCondition(str(body, "patientCondition"));
            s.setTransportMethod(str(body, "transportMethod"));
            s.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(shiftRepo.save(s));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Safety Checklist ──────────────────────────────────────────────────────
    @GetMapping("/{admId}/safety-checklist")
    public ResponseEntity<?> getChecklist(@PathVariable Long admId) {
        return ResponseEntity.ok(checklistRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/safety-checklist")
    public ResponseEntity<?> createChecklist(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtSafetyChecklist c = new OtSafetyChecklist();
            c.setAdmission(adm);
            c.setCorrectPatient(bool(body, "correctPatient"));
            c.setCorrectProcedure(bool(body, "correctProcedure"));
            c.setCorrectSite(bool(body, "correctSite"));
            c.setConsentConfirmed(bool(body, "consentConfirmed"));
            c.setAllergyReviewed(bool(body, "allergyReviewed"));
            c.setAirwayRiskAssessed(bool(body, "airwayRiskAssessed"));
            c.setBloodLossRiskAssessed(bool(body, "bloodLossRiskAssessed"));
            c.setTeamIntroduced(bool(body, "teamIntroduced"));
            c.setAntibioticsGiven(bool(body, "antibioticsGiven"));
            c.setImagingAvailable(bool(body, "imagingAvailable"));
            c.setEquipmentReady(bool(body, "equipmentReady"));
            c.setBloodAvailable(bool(body, "bloodAvailable"));
            c.setAnesthesiaMachineChecked(bool(body, "anesthesiaMachineChecked"));
            c.setPulseOximeterFunctioning(bool(body, "pulseOximeterFunctioning"));
            c.setTimeOutCompleted(bool(body, "timeOutCompleted"));
            c.setProcedureNameConfirmed(bool(body, "procedureNameConfirmed"));
            c.setInstrumentCountCorrect(bool(body, "instrumentCountCorrect"));
            c.setSpecimenLabelled(bool(body, "specimenLabelled"));
            c.setEquipmentProblemsAddressed(bool(body, "equipmentProblemsAddressed"));
            c.setRecoveryPlanConfirmed(bool(body, "recoveryPlanConfirmed"));
            c.setBriefingBy(str(body, "briefingBy"));
            c.setChecklistTime(dt(body, "checklistTime"));
            c.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(checklistRepo.save(c));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Anesthesia ────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/anesthesia")
    public ResponseEntity<?> getAnesthesia(@PathVariable Long admId) {
        return ResponseEntity.ok(anesthesiaRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/anesthesia")
    public ResponseEntity<?> createAnesthesia(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtAnesthesia a = new OtAnesthesia();
            a.setAdmission(adm);
            a.setAnesthesiaType(str(body, "anesthesiaType"));
            a.setStartTime(dt(body, "startTime"));
            a.setEndTime(dt(body, "endTime"));
            a.setDrugsUsed(str(body, "drugsUsed"));
            a.setAirwayDevice(str(body, "airwayDevice"));
            a.setMonitoringDetails(str(body, "monitoringDetails"));
            a.setComplications(str(body, "complications"));
            a.setAnesthesiologist(str(body, "anesthesiologist"));
            a.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(anesthesiaRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Procedure ─────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/procedure")
    public ResponseEntity<?> getProcedure(@PathVariable Long admId) {
        return ResponseEntity.ok(procedureRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/procedure")
    public ResponseEntity<?> createProcedure(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtProcedure p = new OtProcedure();
            p.setAdmission(adm);
            p.setProcedureName(str(body, "procedureName"));
            p.setPrimarySurgeon(str(body, "primarySurgeon"));
            p.setAssistantSurgeon(str(body, "assistantSurgeon"));
            p.setScrubNurse(str(body, "scrubNurse"));
            p.setCirculatingNurse(str(body, "circulatingNurse"));
            p.setAnesthesiologist(str(body, "anesthesiologist"));
            p.setStartTime(dt(body, "startTime"));
            p.setEndTime(dt(body, "endTime"));
            p.setDiagnosisOnTable(str(body, "diagnosisOnTable"));
            p.setProcedureDetails(str(body, "procedureDetails"));
            p.setBloodLossMl(num(body, "bloodLossMl"));
            p.setComplications(str(body, "complications"));
            p.setSpecimenSent(bool(body, "specimenSent"));
            p.setSpecimenDetails(str(body, "specimenDetails"));
            p.setProcedureStatus(str(body, "procedureStatus") != null ? str(body, "procedureStatus") : "COMPLETED");
            p.setOutcome(str(body, "outcome"));
            p.setPatientConditionAtEnd(str(body, "patientConditionAtEnd"));
            return ResponseEntity.ok(procedureRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Implants & Consumables ────────────────────────────────────────────────
    @GetMapping("/{admId}/implant-consumable")
    public ResponseEntity<?> getImplants(@PathVariable Long admId) {
        return ResponseEntity.ok(implantRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/implant-consumable")
    public ResponseEntity<?> createImplant(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtImplantConsumable ic = new OtImplantConsumable();
            ic.setAdmission(adm);
            ic.setItemType(str(body, "itemType"));
            ic.setItemName(str(body, "itemName"));
            ic.setManufacturer(str(body, "manufacturer"));
            ic.setBatchNumber(str(body, "batchNumber"));
            ic.setSerialNumber(str(body, "serialNumber"));
            ic.setQuantity(num(body, "quantity"));
            ic.setUnit(str(body, "unit"));
            ic.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(implantRepo.save(ic));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/implant-consumable/{id}")
    public ResponseEntity<?> deleteImplant(@PathVariable Long id) {
        return implantRepo.findById(id).map(ic -> { implantRepo.delete(ic); return ResponseEntity.ok().build(); })
                .orElse(ResponseEntity.notFound().build());
    }

    // ── Recovery ──────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/recovery")
    public ResponseEntity<?> getRecovery(@PathVariable Long admId) {
        return ResponseEntity.ok(recoveryRepo.findByAdmissionIdOrderByRecordedAtDesc(admId));
    }

    @PostMapping("/{admId}/recovery")
    public ResponseEntity<?> createRecovery(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtRecovery r = new OtRecovery();
            r.setAdmission(adm);
            r.setRecordedAt(dt(body, "recordedAt") != null ? dt(body, "recordedAt") : LocalDateTime.now());
            r.setBloodPressureSystolic(num(body, "bloodPressureSystolic"));
            r.setBloodPressureDiastolic(num(body, "bloodPressureDiastolic"));
            r.setPulse(num(body, "pulse"));
            r.setRespiratoryRate(num(body, "respiratoryRate"));
            r.setTemperature(dbl(body, "temperature"));
            r.setPainScore(num(body, "painScore"));
            r.setSpo2(num(body, "spo2"));
            r.setConsciousness(str(body, "consciousness"));
            r.setDrainStatus(str(body, "drainStatus"));
            r.setBleeding(str(body, "bleeding"));
            r.setAldretteScore(num(body, "aldretteScore"));
            r.setRecordedBy(str(body, "recordedBy"));
            r.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(recoveryRepo.save(r));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Post-Anesthesia ───────────────────────────────────────────────────────
    @GetMapping("/{admId}/post-anesthesia")
    public ResponseEntity<?> getPostAnesthesia(@PathVariable Long admId) {
        return ResponseEntity.ok(postAnesthesiaRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/post-anesthesia")
    public ResponseEntity<?> createPostAnesthesia(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtPostAnesthesia p = new OtPostAnesthesia();
            p.setAdmission(adm);
            p.setAnesthesiologist(str(body, "anesthesiologist"));
            p.setAirwayStatus(str(body, "airwayStatus"));
            p.setConsciousnessLevel(str(body, "consciousnessLevel"));
            p.setPainScore(num(body, "painScore"));
            p.setNausea(bool(body, "nausea"));
            p.setVomiting(bool(body, "vomiting"));
            p.setShivering(bool(body, "shivering"));
            p.setHypotension(bool(body, "hypotension"));
            p.setDesaturation(bool(body, "desaturation"));
            p.setComplications(str(body, "complications"));
            p.setDecision(str(body, "decision"));
            p.setAssessmentTime(dt(body, "assessmentTime") != null ? dt(body, "assessmentTime") : LocalDateTime.now());
            p.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(postAnesthesiaRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Return Transfer ───────────────────────────────────────────────────────
    @GetMapping("/{admId}/return-transfer")
    public ResponseEntity<?> getReturn(@PathVariable Long admId) {
        return ResponseEntity.ok(returnRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/return-transfer")
    public ResponseEntity<?> createReturn(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtReturnTransfer r = new OtReturnTransfer();
            r.setAdmission(adm);
            r.setDestination(str(body, "destination"));
            r.setDestinationDetail(str(body, "destinationDetail"));
            r.setTransferTime(dt(body, "transferTime") != null ? dt(body, "transferTime") : LocalDateTime.now());
            r.setReceivedBy(str(body, "receivedBy"));
            r.setTransferredBy(str(body, "transferredBy"));
            r.setPatientCondition(str(body, "patientCondition"));
            r.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(returnRepo.save(r));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Operative Note ────────────────────────────────────────────────────────
    @GetMapping("/{admId}/operative-note")
    public ResponseEntity<?> getOpNote(@PathVariable Long admId) {
        return ResponseEntity.ok(opNoteRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/operative-note")
    public ResponseEntity<?> createOpNote(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtOperativeNote n = new OtOperativeNote();
            n.setAdmission(adm);
            n.setOperationNote(str(body, "operationNote"));
            n.setFindings(str(body, "findings"));
            n.setProcedurePerformed(str(body, "procedurePerformed"));
            n.setComplications(str(body, "complications"));
            n.setBloodLossMl(num(body, "bloodLossMl"));
            n.setSpecimenDetails(str(body, "specimenDetails"));
            n.setPostOpOrders(str(body, "postOpOrders"));
            n.setCompletedBy(str(body, "completedBy"));
            n.setCompletedAt(dt(body, "completedAt") != null ? dt(body, "completedAt") : LocalDateTime.now());
            return ResponseEntity.ok(opNoteRepo.save(n));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── OT Billing ────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/billing")
    public ResponseEntity<?> getBilling(@PathVariable Long admId) {
        return ResponseEntity.ok(billingRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/billing")
    public ResponseEntity<?> createBilling(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtBilling b = new OtBilling();
            b.setAdmission(adm);
            b.setBillingDate(date(body, "billingDate"));
            b.setOtCharges(dbl(body, "otCharges"));
            b.setSurgeonCharges(dbl(body, "surgeonCharges"));
            b.setAnesthesiologistCharges(dbl(body, "anesthesiologistCharges"));
            b.setConsumableCharges(dbl(body, "consumableCharges"));
            b.setImplantCharges(dbl(body, "implantCharges"));
            b.setNursingCharges(dbl(body, "nursingCharges"));
            b.setMiscCharges(dbl(body, "miscCharges"));
            b.setTotalAmount(dbl(body, "totalAmount"));
            b.setPaymentStatus(str(body, "paymentStatus") != null ? str(body, "paymentStatus") : "PENDING");
            b.setBilledBy(str(body, "billedBy"));
            b.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(billingRepo.save(b));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/billing/{id}")
    public ResponseEntity<?> updateBillingStatus(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return billingRepo.findById(id).map(b -> {
            if (body.containsKey("paymentStatus")) b.setPaymentStatus(str(body, "paymentStatus"));
            if (body.containsKey("remarks")) b.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(billingRepo.save(b));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Helpers ───────────────────────────────────────────────────────────────
    private String str(Map<String, Object> m, String k) {
        return m.get(k) != null ? m.get(k).toString() : null;
    }

    private Integer num(Map<String, Object> m, String k) {
        Object v = m.get(k);
        if (v == null || v.toString().isBlank()) return null;
        try { return Integer.valueOf(v.toString().split("\\.")[0]); } catch (Exception e) { return null; }
    }

    private Double dbl(Map<String, Object> m, String k) {
        Object v = m.get(k);
        if (v == null || v.toString().isBlank()) return null;
        try { return Double.valueOf(v.toString()); } catch (Exception e) { return null; }
    }

    private Boolean bool(Map<String, Object> m, String k) {
        Object v = m.get(k);
        if (v == null) return null;
        if (v instanceof Boolean) return (Boolean) v;
        return Boolean.valueOf(v.toString());
    }

    private LocalDate date(Map<String, Object> m, String k) {
        Object v = m.get(k);
        if (v == null || v.toString().isBlank()) return null;
        try { return LocalDate.parse(v.toString().substring(0, 10)); } catch (Exception e) { return null; }
    }

    private LocalDateTime dt(Map<String, Object> m, String k) {
        Object v = m.get(k);
        if (v == null || v.toString().isBlank()) return null;
        try {
            String s = v.toString();
            if (s.length() == 16) s += ":00";
            return LocalDateTime.parse(s);
        } catch (Exception e) { return null; }
    }
}
