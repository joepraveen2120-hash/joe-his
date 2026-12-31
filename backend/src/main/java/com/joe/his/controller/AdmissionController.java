package com.joe.his.controller;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.ipd.IpdEncounter;
import com.joe.his.entity.master.Bed;
import com.joe.his.repository.*;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.AdmissionFinanceService;
import com.joe.his.service.AfterDischargeService;
import com.joe.his.service.BedService;
import com.joe.his.service.Locks;
import com.joe.his.service.PostAdmissionService;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.emergency.EmergencyService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/admissions")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('ADT_VIEW', 'IPD_VIEW', 'NURSING_VIEW', 'ICU_VIEW')")
public class AdmissionController {

    private static final String EDIT = "@perm.has('ADT_EDIT')";

    private final AdmissionRepository admissionRepo;
    private final PatientRepository   patientRepo;
    private final DoctorRepository    doctorRepo;
    private final DepartmentRepository deptRepo;
    private final WardRepository       wardRepo;
    private final BedRepository        bedRepo;
    private final PostAdmissionService postAdmissionService;
    private final AdmissionFinanceService financeService;
    private final AfterDischargeService afterDischargeService;
    private final BedService bedService;
    private final Locks locks;
    private final RecordNumbers numbers;
    private final PermissionGuard perm;
    private final EmergencyService emergency;

    /** Where the patients in hospital are, for the laboratory that calls the ward and the pharmacy that sends medicines there. The laboratory also sees why they are here. */
    @GetMapping("/places")
    @PreAuthorize("@perm.has('LAB_VIEW', 'PHARMACY_VIEW')")
    public Map<Long, Map<String, String>> places() {
        Map<Long, Map<String, String>> out = new HashMap<>();
        boolean reason = perm.has("LAB_VIEW");
        admissionRepo.findInHouse().forEach(a -> out.put(a.getPatient().getId(), Map.of(
                "bed", a.getBed() != null ? a.getBed().getBedNumber() : "", "ward", a.getWard() != null ? a.getWard().getWardName() : "",
                "reason", reason && a.getAdmissionReason() != null ? a.getAdmissionReason() : "")));
        return out;
    }

    // ── List ──────────────────────────────────────────────────────────────────

    @GetMapping
    public List<Admission> getAll(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {

        List<Admission> list;
        if (from != null || to != null) {
            LocalDateTime f = from != null ? from.atStartOfDay() : LocalDate.of(2000,1,1).atStartOfDay();
            LocalDateTime t = to   != null ? to.atTime(23,59,59) : LocalDate.now().atTime(23,59,59);
            list = admissionRepo.findByAdmissionDateBetweenOrderById(f, t);
        } else if (status != null && !status.isBlank() && !status.equals("ALL")) {
            try {
                list = admissionRepo.findByStatusOrderById(Admission.Status.valueOf(status));
            } catch (IllegalArgumentException e) {
                list = admissionRepo.findAll();
            }
        } else {
            list = admissionRepo.findAll();
        }

        if (status != null && !status.isBlank() && !status.equals("ALL") && (from != null || to != null)) {
            try {
                Admission.Status s = Admission.Status.valueOf(status);
                list = list.stream().filter(a -> a.getStatus() == s).collect(Collectors.toList());
            } catch (IllegalArgumentException ignored) {}
        }

        return list.stream()
                .sorted((a, b) -> b.getAdmissionDate().compareTo(a.getAdmissionDate()))
                .collect(Collectors.toList());
    }

    /** Everybody in a bed now. Insurance opens a case for them. */
    @GetMapping("/active")
    @PreAuthorize("@perm.has('ADT_VIEW', 'IPD_VIEW', 'NURSING_VIEW', 'ICU_VIEW', 'INSURANCE_VIEW')")
    public List<Admission> getActive() {
        return admissionRepo.findInHouse();
    }

    @GetMapping("/pending")
    public List<Admission> getPending() {
        return admissionRepo.findByStatusOrderById(Admission.Status.PENDING)
                .stream().sorted((a, b) -> b.getAdmissionDate().compareTo(a.getAdmissionDate()))
                .collect(Collectors.toList());
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getById(@PathVariable Long id) {
        return admissionRepo.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/patient/{patientId}")
    public List<Admission> getByPatient(@PathVariable Long patientId) {
        return admissionRepo.findByPatientIdOrderById(patientId);
    }

    @GetMapping("/ward/{wardId}")
    public List<Admission> getByWard(@PathVariable Long wardId) {
        return admissionRepo.findInHouse().stream()
                .filter(a -> a.getWard() != null && a.getWard().getId().equals(wardId))
                .collect(Collectors.toList());
    }

    // ── Doctor requests admission (PENDING) ───────────────────────────────────

    @PostMapping("/request")
    @PreAuthorize("@perm.has('ADT_CREATE', 'OPD_CREATE', 'OPD_EDIT')")
    @Transactional
    public ResponseEntity<?> request(@RequestBody Map<String, Object> body) {
        Long patientId = body.get("patientId") != null ? Long.valueOf(body.get("patientId").toString()) : null;
        Long doctorId  = body.get("doctorId")  != null ? Long.valueOf(body.get("doctorId").toString())  : null;

        if (patientId == null) return ResponseEntity.badRequest().body(Map.of("message", "patientId required"));
        if (doctorId  == null) return ResponseEntity.badRequest().body(Map.of("message", "doctorId required"));
        if (isDeceased(patientId))
            return ResponseEntity.badRequest().body(Map.of("message", "This patient is recorded as deceased"));

        locks.patient(patientId);
        // Check not already admitted or pending
        List<Admission> existing = admissionRepo.findByPatientIdOrderById(patientId);
        boolean blocked = existing.stream().anyMatch(a ->
                a.isInHouse() || a.getStatus() == Admission.Status.PENDING);
        if (blocked)
            return ResponseEntity.badRequest().body(Map.of("message", "Patient already has an active or pending admission"));

        Admission a = new Admission();
        a.setAdmissionDate(LocalDateTime.now());
        a.setStatus(Admission.Status.PENDING);

        patientRepo.findById(patientId).ifPresent(a::setPatient);
        doctorRepo.findById(doctorId).ifPresent(a::setDoctor);

        if (body.get("departmentId") != null)
            deptRepo.findById(Long.valueOf(body.get("departmentId").toString())).ifPresent(a::setDepartment);
        if (body.get("appointmentId") != null)
            a.setAppointmentId(Long.valueOf(body.get("appointmentId").toString()));

        a.setAdmissionReason(str(body, "admissionReason"));
        a.setAdmissionType(str(body, "admissionType"));
        a.setPayer(str(body, "payer"));

        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.ADMISSION, a, Admission::setAdmissionNumber, admissionRepo));
    }

    // ── Nurse confirms pending admission (assigns ward/bed → ADMITTED) ────────

    @PostMapping("/{id}/confirm")
    @PreAuthorize("@perm.has('ADT_CREATE', 'ADT_EDIT')")
    @Transactional
    public ResponseEntity<?> confirm(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(id).map(a -> {
            locks.patient(a.getPatient().getId(), a);
            if (a.getStatus() != Admission.Status.PENDING)
                return ResponseEntity.badRequest().body(Map.of("message", "Admission is not in PENDING state"));

            Long bedId = body.get("bedId") != null ? Long.valueOf(body.get("bedId").toString()) : null;
            if (bedId != null) {
                Bed bed = bedService.find(bedId);
                bedService.occupy(bed);
                a.setBed(bed);
                a.setWard(bed.getWard());
            } else if (body.get("wardId") != null) {
                wardRepo.findById(Long.valueOf(body.get("wardId").toString())).ifPresent(a::setWard);
            }

            if (body.get("admissionType") != null) a.setAdmissionType(str(body, "admissionType"));
            if (body.get("payer")         != null) a.setPayer(str(body, "payer"));

            a.setAdmissionDate(LocalDateTime.now());
            a.setStatus(Admission.Status.ADMITTED);
            Admission saved = admissionRepo.save(a);

            // Fan-out: create IPD encounter, close OPD appointment + consultation
            IpdEncounter encounter = postAdmissionService.execute(saved);
            emergency.admitted(saved);
            financeService.afterAdmit(saved, body);

            return ResponseEntity.ok(Map.of(
                "admission",        saved,
                "ipdEncounterNumber", encounter.getEncounterNumber(),
                "ipdEncounterId",   encounter.getId()
            ));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Create Admission ──────────────────────────────────────────────────────

    @PostMapping
    @PreAuthorize("@perm.has('ADT_CREATE')")
    @Transactional
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        Long patientId = body.get("patientId") != null ? Long.valueOf(body.get("patientId").toString()) : null;
        Long doctorId  = body.get("doctorId")  != null ? Long.valueOf(body.get("doctorId").toString())  : null;
        Long bedId     = body.get("bedId")     != null ? Long.valueOf(body.get("bedId").toString())     : null;

        if (patientId == null) return ResponseEntity.badRequest().body(Map.of("message", "patientId required"));
        if (doctorId  == null) return ResponseEntity.badRequest().body(Map.of("message", "doctorId required"));
        if (isDeceased(patientId))
            return ResponseEntity.badRequest().body(Map.of("message", "This patient is recorded as deceased"));

        locks.patient(patientId);
        // Check if patient already has an active admission
        List<Admission> existing = admissionRepo.findByPatientIdOrderById(patientId);
        boolean alreadyAdmitted = existing.stream().anyMatch(Admission::isInHouse);
        if (alreadyAdmitted)
            return ResponseEntity.badRequest().body(Map.of("message", "Patient already has an active admission"));

        Admission a = new Admission();
        a.setAdmissionDate(LocalDateTime.now());
        a.setStatus(Admission.Status.ADMITTED);

        patientRepo.findById(patientId).ifPresent(a::setPatient);
        doctorRepo.findById(doctorId).ifPresent(a::setDoctor);

        if (body.get("departmentId") != null)
            deptRepo.findById(Long.valueOf(body.get("departmentId").toString())).ifPresent(a::setDepartment);

        if (bedId != null) {
            Bed bed = bedService.find(bedId);
            bedService.occupy(bed);
            a.setBed(bed);
            a.setWard(bed.getWard());
        } else if (body.get("wardId") != null) {
            wardRepo.findById(Long.valueOf(body.get("wardId").toString())).ifPresent(a::setWard);
        }

        a.setAdmissionReason(str(body, "admissionReason"));
        a.setAdmissionType(str(body, "admissionType"));
        a.setPayer(str(body, "payer"));

        Admission saved = numbers.save(RecordNumbers.Kind.ADMISSION, a, Admission::setAdmissionNumber, admissionRepo);
        emergency.admitted(saved);
        financeService.afterAdmit(saved, body);
        return ResponseEntity.ok(saved);
    }

    // ── Update ────────────────────────────────────────────────────────────────

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(id).map(a -> {
            locks.patient(a.getPatient().getId(), a);
            if (body.get("admissionReason") != null) a.setAdmissionReason(str(body, "admissionReason"));
            if (body.get("admissionType")   != null) a.setAdmissionType(str(body, "admissionType"));
            if (body.get("payer")           != null) a.setPayer(str(body, "payer"));

            if (body.get("doctorId") != null)
                doctorRepo.findById(Long.valueOf(body.get("doctorId").toString())).ifPresent(a::setDoctor);
            if (body.get("departmentId") != null)
                deptRepo.findById(Long.valueOf(body.get("departmentId").toString())).ifPresent(a::setDepartment);

            // Status correction (admin only)
            if (body.get("status") != null) {
                try { a.setStatus(Admission.Status.valueOf(body.get("status").toString())); } catch (IllegalArgumentException ignored) {}
            }

            // Bed transfer
            if (body.get("bedId") != null) {
                bedService.move(a, bedService.find(Long.valueOf(body.get("bedId").toString())));
            }

            return ResponseEntity.ok(admissionRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Transfer Ward/Bed ─────────────────────────────────────────────────────

    @PostMapping("/{id}/transfer")
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> transfer(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(id).map(a -> {
            locks.patient(a.getPatient().getId(), a);
            if (!a.isInHouse())
                return ResponseEntity.badRequest().body(Map.of("message", "Patient is not currently admitted"));

            if (hasValue(body, "bedId")) {
                bedService.move(a, bedService.find(Long.valueOf(body.get("bedId").toString())));
            } else if (hasValue(body, "wardId")) {
                wardRepo.findById(Long.valueOf(body.get("wardId").toString())).ifPresent(w -> bedService.moveToWard(a, w));
            } else {
                return ResponseEntity.badRequest().body(Map.of("message", "Choose a ward or bed"));
            }

            // The patient stays ADMITTED: a TRANSFERRED status removed them from the ward, IPD and nursing lists
            a.setStatus(Admission.Status.ADMITTED);
            return ResponseEntity.ok(admissionRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Discharge ─────────────────────────────────────────────────────────────

    @PostMapping("/{id}/discharge")
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> discharge(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(id).map(a -> {
            locks.patient(a.getPatient().getId(), a);
            if (a.getStatus() == Admission.Status.DISCHARGED)
                return ResponseEntity.badRequest().body(Map.of("message", "Patient already discharged"));
            afterDischargeService.requireNoOpenCase(a);

            // Free bed
            if (a.getBed() != null) {
                Bed bed = a.getBed();
                bed.setStatus("AVAILABLE");
                bedRepo.save(bed);
            }

            a.setDischargeDate(LocalDateTime.now());
            a.setDischargeType(str(body, "dischargeType"));
            a.setDischargeSummary(str(body, "dischargeSummary"));
            a.setFinalDiagnosis(str(body, "finalDiagnosis"));
            a.setStatus(Admission.Status.DISCHARGED);
            Admission saved = admissionRepo.save(a);
            afterDischargeService.run(saved, false);

            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Bed availability ──────────────────────────────────────────────────────

    @GetMapping("/beds/available")
    public List<Bed> getAvailableBeds(@RequestParam(required = false) Long wardId) {
        if (wardId != null) {
            return bedRepo.findByWardIdOrderById(wardId).stream()
                    .filter(b -> "AVAILABLE".equals(b.getStatus()))
                    .collect(Collectors.toList());
        }
        return bedRepo.findByStatusOrderById("AVAILABLE");
    }

    // ── Stats ─────────────────────────────────────────────────────────────────

    @GetMapping("/stats")
    public Map<String, Object> getStats() {
        long totalBeds     = bedRepo.count();
        long occupiedBeds  = bedRepo.findByStatusOrderById("OCCUPIED").size();
        long availableBeds = bedRepo.findByStatusOrderById("AVAILABLE").size();
        long activeAdmissions = admissionRepo.findInHouse().size();
        long todayAdmissions  = admissionRepo.findByAdmissionDateBetweenOrderById(
                LocalDate.now().atStartOfDay(), LocalDate.now().atTime(23,59,59)).size();
        long todayDischarges  = admissionRepo.findByStatusOrderById(Admission.Status.DISCHARGED).stream()
                .filter(a -> a.getDischargeDate() != null &&
                        a.getDischargeDate().toLocalDate().equals(LocalDate.now()))
                .count();

        long pendingAdmissions = admissionRepo.findByStatusOrderById(Admission.Status.PENDING).size();

        return Map.of(
                "totalBeds", totalBeds,
                "occupiedBeds", occupiedBeds,
                "availableBeds", availableBeds,
                "activeAdmissions", activeAdmissions,
                "pendingAdmissions", pendingAdmissions,
                "todayAdmissions", todayAdmissions,
                "todayDischarges", todayDischarges,
                "occupancyRate", totalBeds > 0 ? Math.round(occupiedBeds * 100.0 / totalBeds) : 0
        );
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private boolean isDeceased(Long patientId) {
        return patientRepo.findById(patientId).filter(p -> "DECEASED".equals(p.getStatus())).isPresent();
    }

    private boolean hasValue(Map<String, Object> m, String k) {
        return m.get(k) != null && !m.get(k).toString().isBlank();
    }

    private String str(Map<String, Object> m, String k) {
        return m.get(k) != null ? m.get(k).toString() : null;
    }
}
