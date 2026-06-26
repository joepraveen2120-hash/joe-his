package com.joe.his.controller;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.ipd.IpdEncounter;
import com.joe.his.entity.master.Bed;
import com.joe.his.repository.*;
import com.joe.his.service.PostAdmissionService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/admissions")
@RequiredArgsConstructor
public class AdmissionController {

    private final AdmissionRepository admissionRepo;
    private final PatientRepository   patientRepo;
    private final DoctorRepository    doctorRepo;
    private final DepartmentRepository deptRepo;
    private final WardRepository       wardRepo;
    private final BedRepository        bedRepo;
    private final PostAdmissionService postAdmissionService;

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
            list = admissionRepo.findByAdmissionDateBetween(f, t);
        } else if (status != null && !status.isBlank() && !status.equals("ALL")) {
            try {
                list = admissionRepo.findByStatus(Admission.Status.valueOf(status));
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

    @GetMapping("/active")
    public List<Admission> getActive() {
        return admissionRepo.findByStatus(Admission.Status.ADMITTED);
    }

    @GetMapping("/pending")
    public List<Admission> getPending() {
        return admissionRepo.findByStatus(Admission.Status.PENDING)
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
        return admissionRepo.findByPatientId(patientId);
    }

    @GetMapping("/ward/{wardId}")
    public List<Admission> getByWard(@PathVariable Long wardId) {
        return admissionRepo.findByWardIdAndStatus(wardId, Admission.Status.ADMITTED);
    }

    // ── Doctor requests admission (PENDING) ───────────────────────────────────

    @PostMapping("/request")
    public ResponseEntity<?> request(@RequestBody Map<String, Object> body) {
        Long patientId = body.get("patientId") != null ? Long.valueOf(body.get("patientId").toString()) : null;
        Long doctorId  = body.get("doctorId")  != null ? Long.valueOf(body.get("doctorId").toString())  : null;

        if (patientId == null) return ResponseEntity.badRequest().body(Map.of("message", "patientId required"));
        if (doctorId  == null) return ResponseEntity.badRequest().body(Map.of("message", "doctorId required"));

        // Check not already admitted or pending
        List<Admission> existing = admissionRepo.findByPatientId(patientId);
        boolean blocked = existing.stream().anyMatch(a ->
                a.getStatus() == Admission.Status.ADMITTED || a.getStatus() == Admission.Status.PENDING);
        if (blocked)
            return ResponseEntity.badRequest().body(Map.of("message", "Patient already has an active or pending admission"));

        Admission a = new Admission();
        a.setAdmissionNumber(generateAdmissionNumber());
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

        return ResponseEntity.ok(admissionRepo.save(a));
    }

    // ── Nurse confirms pending admission (assigns ward/bed → ADMITTED) ────────

    @PostMapping("/{id}/confirm")
    public ResponseEntity<?> confirm(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(id).map(a -> {
            if (a.getStatus() != Admission.Status.PENDING)
                return ResponseEntity.badRequest().body(Map.of("message", "Admission is not in PENDING state"));

            Long bedId = body.get("bedId") != null ? Long.valueOf(body.get("bedId").toString()) : null;
            if (bedId != null) {
                Bed bed = bedRepo.findById(bedId).orElse(null);
                if (bed != null && !"AVAILABLE".equals(bed.getStatus()))
                    return ResponseEntity.badRequest().body(Map.of("message", "Bed is not available"));
                if (bed != null) {
                    a.setBed(bed);
                    a.setWard(bed.getWard());
                    bed.setStatus("OCCUPIED");
                    bedRepo.save(bed);
                }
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

            return ResponseEntity.ok(Map.of(
                "admission",        saved,
                "ipdEncounterNumber", encounter.getEncounterNumber(),
                "ipdEncounterId",   encounter.getId()
            ));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Create Admission ──────────────────────────────────────────────────────

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        Long patientId = body.get("patientId") != null ? Long.valueOf(body.get("patientId").toString()) : null;
        Long doctorId  = body.get("doctorId")  != null ? Long.valueOf(body.get("doctorId").toString())  : null;
        Long bedId     = body.get("bedId")     != null ? Long.valueOf(body.get("bedId").toString())     : null;

        if (patientId == null) return ResponseEntity.badRequest().body(Map.of("message", "patientId required"));
        if (doctorId  == null) return ResponseEntity.badRequest().body(Map.of("message", "doctorId required"));

        // Check if patient already has an active admission
        List<Admission> existing = admissionRepo.findByPatientId(patientId);
        boolean alreadyAdmitted = existing.stream().anyMatch(a -> a.getStatus() == Admission.Status.ADMITTED);
        if (alreadyAdmitted)
            return ResponseEntity.badRequest().body(Map.of("message", "Patient already has an active admission"));

        // Check bed availability
        if (bedId != null) {
            Bed bed = bedRepo.findById(bedId).orElse(null);
            if (bed != null && !"AVAILABLE".equals(bed.getStatus()))
                return ResponseEntity.badRequest().body(Map.of("message", "Bed is not available"));
        }

        Admission a = new Admission();
        a.setAdmissionNumber(generateAdmissionNumber());
        a.setAdmissionDate(LocalDateTime.now());
        a.setStatus(Admission.Status.ADMITTED);

        patientRepo.findById(patientId).ifPresent(a::setPatient);
        doctorRepo.findById(doctorId).ifPresent(a::setDoctor);

        if (body.get("departmentId") != null)
            deptRepo.findById(Long.valueOf(body.get("departmentId").toString())).ifPresent(a::setDepartment);

        if (bedId != null) {
            bedRepo.findById(bedId).ifPresent(bed -> {
                a.setBed(bed);
                a.setWard(bed.getWard());
                bed.setStatus("OCCUPIED");
                bedRepo.save(bed);
            });
        } else if (body.get("wardId") != null) {
            wardRepo.findById(Long.valueOf(body.get("wardId").toString())).ifPresent(a::setWard);
        }

        a.setAdmissionReason(str(body, "admissionReason"));
        a.setAdmissionType(str(body, "admissionType"));
        a.setPayer(str(body, "payer"));

        return ResponseEntity.ok(admissionRepo.save(a));
    }

    // ── Update ────────────────────────────────────────────────────────────────

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(id).map(a -> {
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
                Long newBedId = Long.valueOf(body.get("bedId").toString());
                // Free old bed
                if (a.getBed() != null) {
                    Bed oldBed = a.getBed();
                    oldBed.setStatus("AVAILABLE");
                    bedRepo.save(oldBed);
                }
                bedRepo.findById(newBedId).ifPresent(bed -> {
                    a.setBed(bed);
                    a.setWard(bed.getWard());
                    bed.setStatus("OCCUPIED");
                    bedRepo.save(bed);
                });
            }

            return ResponseEntity.ok(admissionRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Transfer Ward/Bed ─────────────────────────────────────────────────────

    @PostMapping("/{id}/transfer")
    public ResponseEntity<?> transfer(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(id).map(a -> {
            if (a.getStatus() != Admission.Status.ADMITTED)
                return ResponseEntity.badRequest().body("Patient is not currently admitted");

            // Free old bed
            if (a.getBed() != null) {
                Bed oldBed = a.getBed();
                oldBed.setStatus("AVAILABLE");
                bedRepo.save(oldBed);
            }

            Long newBedId = body.get("bedId") != null ? Long.valueOf(body.get("bedId").toString()) : null;
            if (newBedId != null) {
                bedRepo.findById(newBedId).ifPresent(bed -> {
                    a.setBed(bed);
                    a.setWard(bed.getWard());
                    bed.setStatus("OCCUPIED");
                    bedRepo.save(bed);
                });
            } else if (body.get("wardId") != null) {
                wardRepo.findById(Long.valueOf(body.get("wardId").toString())).ifPresent(w -> {
                    a.setWard(w);
                    a.setBed(null);
                });
            }

            a.setStatus(Admission.Status.TRANSFERRED);
            return ResponseEntity.ok(admissionRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Discharge ─────────────────────────────────────────────────────────────

    @PostMapping("/{id}/discharge")
    public ResponseEntity<?> discharge(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return admissionRepo.findById(id).map(a -> {
            if (a.getStatus() == Admission.Status.DISCHARGED)
                return ResponseEntity.badRequest().body("Patient already discharged");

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

            return ResponseEntity.ok(admissionRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Bed availability ──────────────────────────────────────────────────────

    @GetMapping("/beds/available")
    public List<Bed> getAvailableBeds(@RequestParam(required = false) Long wardId) {
        if (wardId != null) {
            return bedRepo.findByWardId(wardId).stream()
                    .filter(b -> "AVAILABLE".equals(b.getStatus()))
                    .collect(Collectors.toList());
        }
        return bedRepo.findByStatus("AVAILABLE");
    }

    // ── Stats ─────────────────────────────────────────────────────────────────

    @GetMapping("/stats")
    public Map<String, Object> getStats() {
        long totalBeds     = bedRepo.count();
        long occupiedBeds  = bedRepo.findByStatus("OCCUPIED").size();
        long availableBeds = bedRepo.findByStatus("AVAILABLE").size();
        long activeAdmissions = admissionRepo.findByStatus(Admission.Status.ADMITTED).size();
        long todayAdmissions  = admissionRepo.findByAdmissionDateBetween(
                LocalDate.now().atStartOfDay(), LocalDate.now().atTime(23,59,59)).size();
        long todayDischarges  = admissionRepo.findByStatus(Admission.Status.DISCHARGED).stream()
                .filter(a -> a.getDischargeDate() != null &&
                        a.getDischargeDate().toLocalDate().equals(LocalDate.now()))
                .count();

        long pendingAdmissions = admissionRepo.findByStatus(Admission.Status.PENDING).size();

        return Map.of(
                "totalBeds", totalBeds,
                "occupiedBeds", occupiedBeds,
                "availableBeds", availableBeds,
                "activeAdmissions", activeAdmissions,
                "pendingAdmissions", pendingAdmissions,
                "todayAdmissions", todayAdmissions,
                "todayDischarges", todayDischarges,
                "occupancyRate", totalBeds > 0 ? (occupiedBeds * 100 / totalBeds) : 0
        );
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private String generateAdmissionNumber() {
        String date = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        long seq = admissionRepo.count() + 1;
        return String.format("IP-%s-%04d", date, seq);
    }

    private String str(Map<String, Object> m, String k) {
        return m.get(k) != null ? m.get(k).toString() : null;
    }
}
