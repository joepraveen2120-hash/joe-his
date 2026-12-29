package com.joe.his.controller;

import com.joe.his.entity.ot.*;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.ot.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

@RestController
@RequestMapping("/api/ot")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('OT_VIEW')")
public class OtController {

    private static final String WRITE = "@perm.has('OT_CREATE', 'OT_EDIT')";
    private static final String EDIT = "@perm.has('OT_EDIT')";
    private static final String DELETE = "@perm.has('OT_EDIT', 'OT_DELETE')";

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

    /** A request number is a time stamp. Two requests in the same millisecond still get different ones. */
    private final AtomicLong lastRequestNumber = new AtomicLong();

    // ── Surgery List (all requests) ───────────────────────────────────────────
    @GetMapping("/requests")
    public ResponseEntity<?> getAllRequests() {
        return ResponseEntity.ok(requestRepo.findAllByOrderByCreatedDateDesc());
    }

    // ── Surgery Request ───────────────────────────────────────────────────────
    @GetMapping("/{admId}/request")
    @PreAuthorize("@perm.has('OT_VIEW', 'IPD_VIEW')")
    public ResponseEntity<?> getRequests(@PathVariable Long admId) {
        return ResponseEntity.ok(requestRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/request")
    @PreAuthorize("@perm.has('OT_CREATE', 'OT_EDIT', 'IPD_CREATE', 'IPD_EDIT', 'EMR_CREATE', 'EMR_EDIT')")
    public ResponseEntity<?> createRequest(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtSurgeryRequest r = new OtSurgeryRequest();
            r.setAdmission(adm);
            r.setRequestNumber("OTR-" + lastRequestNumber.updateAndGet(last -> Math.max(last + 1, System.currentTimeMillis())));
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
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateRequest(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return requestRepo.findById(id).map(r -> {
            r.setProposedProcedure(str(body, "proposedProcedure"));
            r.setSurgeryType(str(body, "surgeryType"));
            r.setRequestingDoctor(str(body, "requestingDoctor"));
            r.setSurgeonName(str(body, "surgeonName"));
            r.setAnesthesiologistName(str(body, "anesthesiologistName"));
            r.setPriority(str(body, "priority"));
            r.setRequestDate(date(body, "requestDate"));
            r.setSpecialRequirements(str(body, "specialRequirements"));
            r.setStatus(str(body, "status"));
            r.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(requestRepo.save(r));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Schedule ──────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/schedule")
    public ResponseEntity<?> getSchedule(@PathVariable Long admId) {
        return ResponseEntity.ok(scheduleRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/schedule")
    @PreAuthorize(WRITE)
    public ResponseEntity<?> createSchedule(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtSchedule s = new OtSchedule();
            s.setAdmission(adm);
            s.setOtCoordinator(str(body, "otCoordinator"));
            s.setRequestedDate(date(body, "requestedDate"));
            s.setScheduledDate(date(body, "scheduledDate"));
            s.setScheduledTime(str(body, "scheduledTime"));
            s.setOtRoom(str(body, "otRoom"));
            s.setOtType(str(body, "otType"));
            s.setSurgeonName(str(body, "surgeonName"));
            s.setAnesthesiologistName(str(body, "anesthesiologistName"));
            s.setScrubNurse(str(body, "scrubNurse"));
            s.setCirculatingNurse(str(body, "circulatingNurse"));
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

    @PutMapping("/schedule/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateSchedule(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return scheduleRepo.findById(id).map(s -> {
            s.setOtCoordinator(str(body, "otCoordinator"));
            s.setRequestedDate(date(body, "requestedDate"));
            s.setScheduledDate(date(body, "scheduledDate"));
            s.setScheduledTime(str(body, "scheduledTime"));
            s.setOtRoom(str(body, "otRoom"));
            s.setOtType(str(body, "otType"));
            s.setSurgeonName(str(body, "surgeonName"));
            s.setAnesthesiologistName(str(body, "anesthesiologistName"));
            s.setScrubNurse(str(body, "scrubNurse"));
            s.setCirculatingNurse(str(body, "circulatingNurse"));
            s.setEstimatedDurationMinutes(num(body, "estimatedDurationMinutes"));
            s.setPriority(str(body, "priority"));
            s.setStatus(str(body, "status"));
            s.setOtAvailabilityConfirmed(bool(body, "otAvailabilityConfirmed"));
            s.setSurgeonAvailabilityConfirmed(bool(body, "surgeonAvailabilityConfirmed"));
            s.setAnesthetistAvailabilityConfirmed(bool(body, "anesthetistAvailabilityConfirmed"));
            s.setEquipmentAvailabilityConfirmed(bool(body, "equipmentAvailabilityConfirmed"));
            s.setImplantAvailabilityConfirmed(bool(body, "implantAvailabilityConfirmed"));
            s.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(scheduleRepo.save(s));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/schedule/{id}")
    @PreAuthorize(DELETE)
    public ResponseEntity<?> deleteSchedule(@PathVariable Long id) {
        if (!scheduleRepo.existsById(id)) return ResponseEntity.notFound().build();
        scheduleRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("message", "Schedule deleted"));
    }

    // ── OT Rooms: master list + availability check ────────────────────────────
    private static final List<Map<String, String>> OT_ROOMS = List.of(
        Map.of("id","OT-1","name","OT 1 — General Surgery"),
        Map.of("id","OT-2","name","OT 2 — Orthopaedics"),
        Map.of("id","OT-3","name","OT 3 — Neuro Surgery"),
        Map.of("id","OT-4","name","OT 4 — Cardiac Surgery"),
        Map.of("id","OT-5","name","OT 5 — Gynaecology"),
        Map.of("id","OT-6","name","OT 6 — ENT / Ophthalmology"),
        Map.of("id","OT-7","name","OT 7 — Paediatric"),
        Map.of("id","OT-8","name","OT 8 — Urology"),
        Map.of("id","OT-9","name","OT 9 — Emergency / Trauma"),
        Map.of("id","OT-10","name","OT 10 — Minor OT")
    );

    @GetMapping("/rooms")
    public ResponseEntity<?> getRooms() {
        return ResponseEntity.ok(OT_ROOMS);
    }

    @GetMapping("/rooms/availability")
    public ResponseEntity<?> getRoomAvailability(@RequestParam String date,
                                                  @RequestParam(required = false) Long excludeAdmId) {
        LocalDate ld;
        try { ld = LocalDate.parse(date); } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", "Invalid date format — use YYYY-MM-DD"));
        }
        List<OtSchedule> booked = scheduleRepo.findByScheduledDate(ld);
        // Collect booked rooms for this date (excluding the current admission if re-scheduling)
        java.util.Set<String> bookedRooms = new java.util.HashSet<>();
        for (OtSchedule s : booked) {
            if (s.getOtRoom() != null
                    && !"CANCELLED".equalsIgnoreCase(s.getStatus())
                    && (excludeAdmId == null || !s.getAdmission().getId().equals(excludeAdmId))) {
                bookedRooms.add(s.getOtRoom());
            }
        }
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, String> room : OT_ROOMS) {
            Map<String, Object> r = new LinkedHashMap<>(room);
            boolean free = !bookedRooms.contains(room.get("id"));
            r.put("available", free);
            r.put("status", free ? "AVAILABLE" : "BOOKED");
            result.add(r);
        }
        return ResponseEntity.ok(result);
    }

    // ── Booking ───────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/booking")
    public ResponseEntity<?> getBooking(@PathVariable Long admId) {
        return ResponseEntity.ok(bookingRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/booking")
    @PreAuthorize(WRITE)
    public ResponseEntity<?> createBooking(@PathVariable Long admId, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(admId).map(adm -> {
            OtBooking b = new OtBooking();
            b.setAdmission(adm);
            b.setOtRoom(str(body, "otRoom"));
            b.setTableNumber(str(body, "tableNumber"));
            b.setStartTime(dt(body, "startTime"));
            b.setEndTime(dt(body, "endTime"));
            b.setBookingDateTime(dt(body, "bookingDateTime"));
            b.setSurgeonName(str(body, "surgeonName"));
            b.setAnesthesiologistName(str(body, "anesthesiologistName"));
            b.setConfirmedBy(str(body, "confirmedBy"));
            b.setBookedBy(str(body, "bookedBy"));
            b.setStatus(str(body, "status") != null ? str(body, "status") : "BOOKED");
            b.setBookingStatus(str(body, "bookingStatus") != null ? str(body, "bookingStatus") : "CONFIRMED");
            b.setPatientReadiness(str(body, "patientReadiness") != null ? str(body, "patientReadiness") : "READY");
            b.setPreOpChecklistDone(bool(body, "preOpChecklistDone"));
            b.setConsentObtained(bool(body, "consentObtained"));
            b.setBloodArranged(bool(body, "bloodArranged"));
            b.setSpecialEquipmentReady(bool(body, "specialEquipmentReady"));
            b.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(bookingRepo.save(b));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/booking/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateBooking(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return bookingRepo.findById(id).map(b -> {
            b.setOtRoom(str(body, "otRoom"));
            b.setTableNumber(str(body, "tableNumber"));
            b.setStartTime(dt(body, "startTime"));
            b.setEndTime(dt(body, "endTime"));
            b.setBookingDateTime(dt(body, "bookingDateTime"));
            b.setSurgeonName(str(body, "surgeonName"));
            b.setAnesthesiologistName(str(body, "anesthesiologistName"));
            b.setConfirmedBy(str(body, "confirmedBy"));
            b.setBookedBy(str(body, "bookedBy"));
            b.setStatus(str(body, "status"));
            b.setBookingStatus(str(body, "bookingStatus"));
            b.setPatientReadiness(str(body, "patientReadiness"));
            b.setPreOpChecklistDone(bool(body, "preOpChecklistDone"));
            b.setConsentObtained(bool(body, "consentObtained"));
            b.setBloodArranged(bool(body, "bloodArranged"));
            b.setSpecialEquipmentReady(bool(body, "specialEquipmentReady"));
            b.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(bookingRepo.save(b));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Pre-Op Assessment ─────────────────────────────────────────────────────
    @GetMapping("/{admId}/pre-op-assessment")
    public ResponseEntity<?> getPreOp(@PathVariable Long admId) {
        return ResponseEntity.ok(preOpRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/pre-op-assessment")
    @PreAuthorize(WRITE)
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
            a.setConductedBy(str(body, "conductedBy"));
            a.setAsaGrade(str(body, "asaGrade"));
            a.setMallampatiScore(str(body, "mallampatiScore"));
            a.setAirwayAssessment(str(body, "airwayAssessment"));
            a.setMouthOpening(str(body, "mouthOpening"));
            a.setNeckMobility(str(body, "neckMobility"));
            a.setDentition(str(body, "dentition"));
            a.setFitForAnesthesia(str(body, "fitForAnesthesia"));
            a.setCurrentMedications(str(body, "currentMedications"));
            a.setPreviousAnesthesia(str(body, "previousAnesthesia"));
            a.setPreviousSurgery(str(body, "previousSurgery"));
            a.setComorbidities(str(body, "comorbidities"));
            a.setLabFindings(str(body, "labFindings"));
            a.setEcgFindings(str(body, "ecgFindings"));
            a.setEchoFindings(str(body, "echoFindings"));
            a.setXrayFindings(str(body, "xrayFindings"));
            a.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(preOpRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/pre-op-assessment/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updatePreOp(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return preOpRepo.findById(id).map(a -> {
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
            a.setConductedBy(str(body, "conductedBy"));
            a.setAsaGrade(str(body, "asaGrade"));
            a.setMallampatiScore(str(body, "mallampatiScore"));
            a.setAirwayAssessment(str(body, "airwayAssessment"));
            a.setMouthOpening(str(body, "mouthOpening"));
            a.setNeckMobility(str(body, "neckMobility"));
            a.setDentition(str(body, "dentition"));
            a.setFitForAnesthesia(str(body, "fitForAnesthesia"));
            a.setCurrentMedications(str(body, "currentMedications"));
            a.setPreviousAnesthesia(str(body, "previousAnesthesia"));
            a.setPreviousSurgery(str(body, "previousSurgery"));
            a.setComorbidities(str(body, "comorbidities"));
            a.setLabFindings(str(body, "labFindings"));
            a.setEcgFindings(str(body, "ecgFindings"));
            a.setEchoFindings(str(body, "echoFindings"));
            a.setXrayFindings(str(body, "xrayFindings"));
            a.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(preOpRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Pre-Anesthesia ────────────────────────────────────────────────────────
    @GetMapping("/{admId}/pre-anesthesia")
    public ResponseEntity<?> getPreAnesthesia(@PathVariable Long admId) {
        return ResponseEntity.ok(preAnesthesiaRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/pre-anesthesia")
    @PreAuthorize(WRITE)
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
            p.setPlannedAnesthesiaType(str(body, "plannedAnesthesiaType"));
            p.setAssessmentDate(date(body, "assessmentDate"));
            p.setFastingDuration(num(body, "fastingDuration"));
            p.setIvAccess(str(body, "ivAccess"));
            p.setIvAccessSite(str(body, "ivAccessSite"));
            p.setAlternativePlan(str(body, "alternativePlan"));
            p.setPremedication(str(body, "premedication"));
            p.setRegionalAnesthesiaPlan(str(body, "regionalAnesthesiaPlan"));
            p.setAnticipatedDifficultAirway(bool(body, "anticipatedDifficultAirway"));
            p.setRapidSequenceInduction(bool(body, "rapidSequenceInduction"));
            p.setEquipmentChecked(bool(body, "equipmentChecked"));
            p.setMachineChecked(bool(body, "machineChecked"));
            p.setDrugsChecked(bool(body, "drugsChecked"));
            p.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(preAnesthesiaRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/pre-anesthesia/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updatePreAnesthesia(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return preAnesthesiaRepo.findById(id).map(p -> {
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
            p.setPlannedAnesthesiaType(str(body, "plannedAnesthesiaType"));
            p.setAssessmentDate(date(body, "assessmentDate"));
            p.setFastingDuration(num(body, "fastingDuration"));
            p.setIvAccess(str(body, "ivAccess"));
            p.setIvAccessSite(str(body, "ivAccessSite"));
            p.setAlternativePlan(str(body, "alternativePlan"));
            p.setPremedication(str(body, "premedication"));
            p.setRegionalAnesthesiaPlan(str(body, "regionalAnesthesiaPlan"));
            p.setAnticipatedDifficultAirway(bool(body, "anticipatedDifficultAirway"));
            p.setRapidSequenceInduction(bool(body, "rapidSequenceInduction"));
            p.setEquipmentChecked(bool(body, "equipmentChecked"));
            p.setMachineChecked(bool(body, "machineChecked"));
            p.setDrugsChecked(bool(body, "drugsChecked"));
            p.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(preAnesthesiaRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Consent ───────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/consent")
    public ResponseEntity<?> getConsents(@PathVariable Long admId) {
        return ResponseEntity.ok(consentRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/consent")
    @PreAuthorize(WRITE)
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
            c.setConsentObtainedBy(str(body, "consentObtainedBy"));
            c.setPatientName(str(body, "patientName"));
            c.setGuardianName(str(body, "guardianName"));
            c.setConsentFor(str(body, "consentFor"));
            c.setLanguageUsed(str(body, "languageUsed"));
            c.setWitnessName(str(body, "witnessName"));
            c.setRisksExplained(bool(body, "risksExplained"));
            c.setBenefitsExplained(bool(body, "benefitsExplained"));
            c.setAlternativesExplained(bool(body, "alternativesExplained"));
            c.setPatientUnderstood(bool(body, "patientUnderstood"));
            c.setPatientSigned(bool(body, "patientSigned"));
            c.setGuardianSigned(bool(body, "guardianSigned"));
            c.setWitnessSigned(bool(body, "witnessSigned"));
            c.setInterpreterRequired(bool(body, "interpreterRequired"));
            return ResponseEntity.ok(consentRepo.save(c));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/consent/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateConsent(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return consentRepo.findById(id).map(c -> {
            c.setConsentType(str(body, "consentType"));
            c.setSignedBy(str(body, "signedBy"));
            c.setRelationship(str(body, "relationship"));
            c.setWitness(str(body, "witness"));
            c.setConsentDate(date(body, "consentDate"));
            c.setVerifiedBy(str(body, "verifiedBy"));
            c.setRemarks(str(body, "remarks"));
            c.setConsentObtainedBy(str(body, "consentObtainedBy"));
            c.setPatientName(str(body, "patientName"));
            c.setGuardianName(str(body, "guardianName"));
            c.setConsentFor(str(body, "consentFor"));
            c.setLanguageUsed(str(body, "languageUsed"));
            c.setWitnessName(str(body, "witnessName"));
            c.setRisksExplained(bool(body, "risksExplained"));
            c.setBenefitsExplained(bool(body, "benefitsExplained"));
            c.setAlternativesExplained(bool(body, "alternativesExplained"));
            c.setPatientUnderstood(bool(body, "patientUnderstood"));
            c.setPatientSigned(bool(body, "patientSigned"));
            c.setGuardianSigned(bool(body, "guardianSigned"));
            c.setWitnessSigned(bool(body, "witnessSigned"));
            c.setInterpreterRequired(bool(body, "interpreterRequired"));
            return ResponseEntity.ok(consentRepo.save(c));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Patient Preparation ───────────────────────────────────────────────────
    @GetMapping("/{admId}/preparation")
    public ResponseEntity<?> getPreparation(@PathVariable Long admId) {
        return ResponseEntity.ok(prepRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/preparation")
    @PreAuthorize(WRITE)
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
            p.setPreparedBy(str(body, "preparedBy"));
            p.setPreparedAt(dt(body, "preparedAt"));
            p.setSiteMarkingBy(str(body, "siteMarkingBy"));
            p.setSkinPreparation(bool(body, "skinPreparation"));
            p.setDentalProsthesisRemoved(bool(body, "dentalProsthesisRemoved"));
            p.setHearingAidRemoved(bool(body, "hearingAidRemoved"));
            p.setPatientGownOn(bool(body, "patientGownOn"));
            p.setIdBandVerified(bool(body, "idBandVerified"));
            p.setNgtInserted(bool(body, "ngtInserted"));
            p.setPremedicationGiven(bool(body, "premedicationGiven"));
            p.setPatientWeighed(bool(body, "patientWeighed"));
            p.setBloodGroupVerified(bool(body, "bloodGroupVerified"));
            p.setCrossmatchDone(bool(body, "crossmatchDone"));
            p.setPremedicationDetails(str(body, "premedicationDetails"));
            p.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(prepRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/preparation/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updatePreparation(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return prepRepo.findById(id).map(p -> {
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
            p.setPreparedBy(str(body, "preparedBy"));
            p.setPreparedAt(dt(body, "preparedAt"));
            p.setSiteMarkingBy(str(body, "siteMarkingBy"));
            p.setSkinPreparation(bool(body, "skinPreparation"));
            p.setDentalProsthesisRemoved(bool(body, "dentalProsthesisRemoved"));
            p.setHearingAidRemoved(bool(body, "hearingAidRemoved"));
            p.setPatientGownOn(bool(body, "patientGownOn"));
            p.setIdBandVerified(bool(body, "idBandVerified"));
            p.setNgtInserted(bool(body, "ngtInserted"));
            p.setPremedicationGiven(bool(body, "premedicationGiven"));
            p.setPatientWeighed(bool(body, "patientWeighed"));
            p.setBloodGroupVerified(bool(body, "bloodGroupVerified"));
            p.setCrossmatchDone(bool(body, "crossmatchDone"));
            p.setPremedicationDetails(str(body, "premedicationDetails"));
            p.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(prepRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Patient Shift ─────────────────────────────────────────────────────────
    @GetMapping("/{admId}/patient-shift")
    public ResponseEntity<?> getShift(@PathVariable Long admId) {
        return ResponseEntity.ok(shiftRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/patient-shift")
    @PreAuthorize(WRITE)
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
            s.setShiftDateTime(dt(body, "shiftDateTime"));
            s.setShiftedFrom(str(body, "shiftedFrom"));
            s.setShiftedBy(str(body, "shiftedBy"));
            s.setEscortedBy(str(body, "escortedBy"));
            s.setTransportMode(str(body, "transportMode"));
            s.setReceivedBy(str(body, "receivedBy"));
            s.setOxygenAdministered(bool(body, "oxygenAdministered"));
            s.setIvRunning(bool(body, "ivRunning"));
            s.setMonitorAttached(bool(body, "monitorAttached"));
            s.setHandoverGiven(bool(body, "handoverGiven"));
            return ResponseEntity.ok(shiftRepo.save(s));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/patient-shift/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateShift(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return shiftRepo.findById(id).map(s -> {
            s.setShiftTime(dt(body, "shiftTime"));
            s.setTransportStaff(str(body, "transportStaff"));
            s.setFromWard(str(body, "fromWard"));
            s.setToOtRoom(str(body, "toOtRoom"));
            s.setPatientCondition(str(body, "patientCondition"));
            s.setTransportMethod(str(body, "transportMethod"));
            s.setRemarks(str(body, "remarks"));
            s.setShiftDateTime(dt(body, "shiftDateTime"));
            s.setShiftedFrom(str(body, "shiftedFrom"));
            s.setShiftedBy(str(body, "shiftedBy"));
            s.setEscortedBy(str(body, "escortedBy"));
            s.setTransportMode(str(body, "transportMode"));
            s.setReceivedBy(str(body, "receivedBy"));
            s.setOxygenAdministered(bool(body, "oxygenAdministered"));
            s.setIvRunning(bool(body, "ivRunning"));
            s.setMonitorAttached(bool(body, "monitorAttached"));
            s.setHandoverGiven(bool(body, "handoverGiven"));
            return ResponseEntity.ok(shiftRepo.save(s));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Safety Checklist ──────────────────────────────────────────────────────
    @GetMapping("/{admId}/safety-checklist")
    public ResponseEntity<?> getChecklist(@PathVariable Long admId) {
        return ResponseEntity.ok(checklistRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/safety-checklist")
    @PreAuthorize(WRITE)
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
            c.setChecklistDate(date(body, "checklistDate"));
            c.setConductedBy(str(body, "conductedBy"));
            c.setSignInPatientIdentityConfirmed(bool(body, "signInPatientIdentityConfirmed"));
            c.setSignInSiteMarked(bool(body, "signInSiteMarked"));
            c.setSignInConsentConfirmed(bool(body, "signInConsentConfirmed"));
            c.setSignInAnesthesiaMachineChecked(bool(body, "signInAnesthesiaMachineChecked"));
            c.setSignInPulseOximeter(bool(body, "signInPulseOximeter"));
            c.setSignInKnownAllergy(bool(body, "signInKnownAllergy"));
            c.setSignInDifficultAirway(bool(body, "signInDifficultAirway"));
            c.setSignInRiskOfBloodLoss(bool(body, "signInRiskOfBloodLoss"));
            c.setTimeOutTeamIntroduced(bool(body, "timeOutTeamIntroduced"));
            c.setTimeOutPatientNameConfirmed(bool(body, "timeOutPatientNameConfirmed"));
            c.setTimeOutSiteConfirmed(bool(body, "timeOutSiteConfirmed"));
            c.setTimeOutProcedureConfirmed(bool(body, "timeOutProcedureConfirmed"));
            c.setTimeOutAntibioticGiven(bool(body, "timeOutAntibioticGiven"));
            c.setTimeOutEssentialImagingDisplayed(bool(body, "timeOutEssentialImagingDisplayed"));
            c.setTimeOutSpecialConcerns(bool(body, "timeOutSpecialConcerns"));
            c.setSignOutProcedureRecorded(bool(body, "signOutProcedureRecorded"));
            c.setSignOutSpecimenLabeled(bool(body, "signOutSpecimenLabeled"));
            c.setSignOutEquipmentCounted(bool(body, "signOutEquipmentCounted"));
            c.setSignOutPatientRecoveryAddressed(bool(body, "signOutPatientRecoveryAddressed"));
            return ResponseEntity.ok(checklistRepo.save(c));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/safety-checklist/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateChecklist(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return checklistRepo.findById(id).map(c -> {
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
            c.setChecklistDate(date(body, "checklistDate"));
            c.setConductedBy(str(body, "conductedBy"));
            c.setSignInPatientIdentityConfirmed(bool(body, "signInPatientIdentityConfirmed"));
            c.setSignInSiteMarked(bool(body, "signInSiteMarked"));
            c.setSignInConsentConfirmed(bool(body, "signInConsentConfirmed"));
            c.setSignInAnesthesiaMachineChecked(bool(body, "signInAnesthesiaMachineChecked"));
            c.setSignInPulseOximeter(bool(body, "signInPulseOximeter"));
            c.setSignInKnownAllergy(bool(body, "signInKnownAllergy"));
            c.setSignInDifficultAirway(bool(body, "signInDifficultAirway"));
            c.setSignInRiskOfBloodLoss(bool(body, "signInRiskOfBloodLoss"));
            c.setTimeOutTeamIntroduced(bool(body, "timeOutTeamIntroduced"));
            c.setTimeOutPatientNameConfirmed(bool(body, "timeOutPatientNameConfirmed"));
            c.setTimeOutSiteConfirmed(bool(body, "timeOutSiteConfirmed"));
            c.setTimeOutProcedureConfirmed(bool(body, "timeOutProcedureConfirmed"));
            c.setTimeOutAntibioticGiven(bool(body, "timeOutAntibioticGiven"));
            c.setTimeOutEssentialImagingDisplayed(bool(body, "timeOutEssentialImagingDisplayed"));
            c.setTimeOutSpecialConcerns(bool(body, "timeOutSpecialConcerns"));
            c.setSignOutProcedureRecorded(bool(body, "signOutProcedureRecorded"));
            c.setSignOutSpecimenLabeled(bool(body, "signOutSpecimenLabeled"));
            c.setSignOutEquipmentCounted(bool(body, "signOutEquipmentCounted"));
            c.setSignOutPatientRecoveryAddressed(bool(body, "signOutPatientRecoveryAddressed"));
            return ResponseEntity.ok(checklistRepo.save(c));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Anesthesia ────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/anesthesia")
    public ResponseEntity<?> getAnesthesia(@PathVariable Long admId) {
        return ResponseEntity.ok(anesthesiaRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/anesthesia")
    @PreAuthorize(WRITE)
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
            a.setTotalDuration(num(body, "totalDuration"));
            a.setIntubationAttempts(num(body, "intubationAttempts"));
            a.setInductionAgent(str(body, "inductionAgent"));
            a.setInductionDose(str(body, "inductionDose"));
            a.setMaintenanceAgent(str(body, "maintenanceAgent"));
            a.setMaintenanceDose(str(body, "maintenanceDose"));
            a.setMuscleRelaxant(str(body, "muscleRelaxant"));
            a.setMuscleRelaxantDose(str(body, "muscleRelaxantDose"));
            a.setAirwayManagement(str(body, "airwayManagement"));
            a.setReversalAgent(str(body, "reversalAgent"));
            a.setReversal(str(body, "reversal"));
            return ResponseEntity.ok(anesthesiaRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/anesthesia/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateAnesthesia(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return anesthesiaRepo.findById(id).map(a -> {
            a.setAnesthesiaType(str(body, "anesthesiaType"));
            a.setStartTime(dt(body, "startTime"));
            a.setEndTime(dt(body, "endTime"));
            a.setDrugsUsed(str(body, "drugsUsed"));
            a.setAirwayDevice(str(body, "airwayDevice"));
            a.setMonitoringDetails(str(body, "monitoringDetails"));
            a.setComplications(str(body, "complications"));
            a.setAnesthesiologist(str(body, "anesthesiologist"));
            a.setRemarks(str(body, "remarks"));
            a.setTotalDuration(num(body, "totalDuration"));
            a.setIntubationAttempts(num(body, "intubationAttempts"));
            a.setInductionAgent(str(body, "inductionAgent"));
            a.setInductionDose(str(body, "inductionDose"));
            a.setMaintenanceAgent(str(body, "maintenanceAgent"));
            a.setMaintenanceDose(str(body, "maintenanceDose"));
            a.setMuscleRelaxant(str(body, "muscleRelaxant"));
            a.setMuscleRelaxantDose(str(body, "muscleRelaxantDose"));
            a.setAirwayManagement(str(body, "airwayManagement"));
            a.setReversalAgent(str(body, "reversalAgent"));
            a.setReversal(str(body, "reversal"));
            return ResponseEntity.ok(anesthesiaRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Procedure ─────────────────────────────────────────────────────────────
    @GetMapping("/{admId}/procedure")
    public ResponseEntity<?> getProcedure(@PathVariable Long admId) {
        return ResponseEntity.ok(procedureRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/procedure")
    @PreAuthorize(WRITE)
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
            p.setSurgeon(str(body, "surgeon"));
            p.setApproach(str(body, "approach"));
            p.setPosition(str(body, "position"));
            p.setSkinIncisionTime(dt(body, "skinIncisionTime"));
            p.setClosureTime(dt(body, "closureTime"));
            p.setUrineOutputMl(num(body, "urineOutputMl"));
            p.setFluidIn(num(body, "fluidIn"));
            p.setFluidOut(num(body, "fluidOut"));
            p.setIntraOpFindings(str(body, "intraOpFindings"));
            p.setDrainInserted(bool(body, "drainInserted"));
            p.setDrainDetails(str(body, "drainDetails"));
            p.setPackingDone(bool(body, "packingDone"));
            p.setElectrocauteryUsed(bool(body, "electrocauteryUsed"));
            p.setTourniquet(bool(body, "tourniquet"));
            p.setTourniquetTime(num(body, "tourniquetTime"));
            p.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(procedureRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PutMapping("/procedure/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateProcedure(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return procedureRepo.findById(id).map(p -> {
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
            p.setProcedureStatus(str(body, "procedureStatus"));
            p.setOutcome(str(body, "outcome"));
            p.setPatientConditionAtEnd(str(body, "patientConditionAtEnd"));
            p.setSurgeon(str(body, "surgeon"));
            p.setApproach(str(body, "approach"));
            p.setPosition(str(body, "position"));
            p.setSkinIncisionTime(dt(body, "skinIncisionTime"));
            p.setClosureTime(dt(body, "closureTime"));
            p.setUrineOutputMl(num(body, "urineOutputMl"));
            p.setFluidIn(num(body, "fluidIn"));
            p.setFluidOut(num(body, "fluidOut"));
            p.setIntraOpFindings(str(body, "intraOpFindings"));
            p.setDrainInserted(bool(body, "drainInserted"));
            p.setDrainDetails(str(body, "drainDetails"));
            p.setPackingDone(bool(body, "packingDone"));
            p.setElectrocauteryUsed(bool(body, "electrocauteryUsed"));
            p.setTourniquet(bool(body, "tourniquet"));
            p.setTourniquetTime(num(body, "tourniquetTime"));
            p.setRemarks(str(body, "remarks"));
            return ResponseEntity.ok(procedureRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Implants & Consumables ────────────────────────────────────────────────
    @GetMapping("/{admId}/implant-consumable")
    public ResponseEntity<?> getImplants(@PathVariable Long admId) {
        return ResponseEntity.ok(implantRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/implant-consumable")
    @PreAuthorize(WRITE)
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

    @PutMapping("/implant-consumable/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateImplant(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return implantRepo.findById(id).map(ic -> {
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
    @PreAuthorize(DELETE)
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
    @PreAuthorize(WRITE)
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

    @PutMapping("/recovery/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateRecovery(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return recoveryRepo.findById(id).map(r -> {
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

    @DeleteMapping("/recovery/{id}")
    @PreAuthorize(DELETE)
    public ResponseEntity<?> deleteRecovery(@PathVariable Long id) {
        return recoveryRepo.findById(id).map(r -> { recoveryRepo.delete(r); return ResponseEntity.ok().build(); })
                .orElse(ResponseEntity.notFound().build());
    }

    // ── Post-Anesthesia ───────────────────────────────────────────────────────
    @GetMapping("/{admId}/post-anesthesia")
    public ResponseEntity<?> getPostAnesthesia(@PathVariable Long admId) {
        return ResponseEntity.ok(postAnesthesiaRepo.findByAdmissionIdOrderByCreatedDateDesc(admId));
    }

    @PostMapping("/{admId}/post-anesthesia")
    @PreAuthorize(WRITE)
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

    @PutMapping("/post-anesthesia/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updatePostAnesthesia(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return postAnesthesiaRepo.findById(id).map(p -> {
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
    @PreAuthorize(WRITE)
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

    @PutMapping("/return-transfer/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateReturn(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return returnRepo.findById(id).map(r -> {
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
    @PreAuthorize(WRITE)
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

    @PutMapping("/operative-note/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateOpNote(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return opNoteRepo.findById(id).map(n -> {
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
    @PreAuthorize(WRITE)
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
    @PreAuthorize(EDIT)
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
