package com.joe.his.controller;

import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.RadiologyOrderRepository;
import com.joe.his.service.RecordNumbers;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/radiology")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('RADIOLOGY_VIEW')")
public class RadiologyController {

    private static final String EDIT = "@perm.has('RADIOLOGY_EDIT')";
    /** A finished report can also be signed by a doctor who only looks at the images otherwise. */
    private static final String SIGN = "@perm.has('RADIOLOGY_EDIT') or @perm.doctorWith('RADIOLOGY_VIEW')";

    private final RadiologyOrderRepository radRepo;
    private final PatientRepository        patientRepo;
    private final DoctorRepository         doctorRepo;
    private final RecordNumbers numbers;

    @GetMapping("/orders")
    public List<RadiologyOrder> getAll(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        List<RadiologyOrder> list;
        if (from != null || to != null) {
            LocalDateTime f = from != null ? from.atStartOfDay() : LocalDate.of(2000,1,1).atStartOfDay();
            LocalDateTime t = to   != null ? to.atTime(23,59,59) : LocalDate.now().atTime(23,59,59);
            list = radRepo.findByCreatedDateBetween(f, t);
        } else {
            list = radRepo.findAllByOrderByIdDesc();
        }
        if (status != null && !status.isBlank() && !status.equals("ALL")) {
            try {
                RadiologyOrder.Status s = RadiologyOrder.Status.valueOf(status);
                list = list.stream().filter(o -> o.getStatus() == s).toList();
            } catch (IllegalArgumentException ignored) {}
        }
        return list;
    }

    @GetMapping("/orders/patient/{patientId}")
    @PreAuthorize("@perm.seesImaging()")
    public List<RadiologyOrder> getByPatient(@PathVariable Long patientId) {
        return radRepo.findByPatientIdOrderByIdDesc(patientId);
    }

    @GetMapping("/orders/{id}")
    public ResponseEntity<?> getById(@PathVariable Long id) {
        return radRepo.findById(id).map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders")
    @PreAuthorize("@perm.has('RADIOLOGY_CREATE')")
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        RadiologyOrder o = new RadiologyOrder();

        Long patientId = body.get("patientId") != null ? Long.valueOf(body.get("patientId").toString()) : null;
        if (patientId == null) return ResponseEntity.badRequest().body("patientId required");
        patientRepo.findById(patientId).ifPresent(o::setPatient);

        if (body.get("referringDoctorId") != null)
            doctorRepo.findById(Long.valueOf(body.get("referringDoctorId").toString())).ifPresent(o::setReferringDoctor);

        if (body.get("radiologistId") != null)
            doctorRepo.findById(Long.valueOf(body.get("radiologistId").toString())).ifPresent(o::setRadiologist);

        o.setModality(str(body, "modality"));
        o.setProcedure(str(body, "procedure") != null ? str(body, "procedure") : "");
        o.setClinicalHistory(str(body, "clinicalHistory"));
        o.setPriority(body.get("priority") != null ? body.get("priority").toString() : "ROUTINE");
        o.setStatus(RadiologyOrder.Status.ORDERED);

        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.RADIOLOGY_ORDER, o, RadiologyOrder::setOrderNumber, radRepo));
    }

    @PutMapping("/orders/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return radRepo.findById(id).map(o -> {
            if (body.get("modality")        != null) o.setModality(str(body, "modality"));
            if (body.get("procedure")       != null) o.setProcedure(str(body, "procedure"));
            if (body.get("clinicalHistory") != null) o.setClinicalHistory(str(body, "clinicalHistory"));
            if (body.get("priority")        != null) o.setPriority(str(body, "priority"));
            if (body.get("technician")      != null) o.setTechnician(str(body, "technician"));
            if (body.get("room")            != null) o.setRoom(str(body, "room"));
            if (body.get("findings")        != null) o.setFindings(str(body, "findings"));
            if (body.get("impression")      != null) o.setImpression(str(body, "impression"));
            if (body.get("recommendation")  != null) o.setRecommendation(str(body, "recommendation"));
            if (body.get("studyInstanceUid")!= null) o.setStudyInstanceUid(str(body, "studyInstanceUid"));

            if (body.get("scheduledAt") != null && !body.get("scheduledAt").toString().isBlank()) {
                try { o.setScheduledAt(LocalDateTime.parse(body.get("scheduledAt").toString())); }
                catch (Exception ignored) {}
            }

            if (body.get("referringDoctorId") != null)
                doctorRepo.findById(Long.valueOf(body.get("referringDoctorId").toString())).ifPresent(o::setReferringDoctor);

            if (body.get("radiologistId") != null)
                doctorRepo.findById(Long.valueOf(body.get("radiologistId").toString())).ifPresent(o::setRadiologist);

            if (body.get("status") != null) {
                try { o.setStatus(RadiologyOrder.Status.valueOf(body.get("status").toString())); }
                catch (IllegalArgumentException ignored) {}
            }

            return ResponseEntity.ok(radRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Dedicated action endpoints ────────────────────────────────────────────

    @PostMapping("/orders/{id}/schedule")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> schedule(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return radRepo.findById(id).map(o -> {
            if (body.get("scheduledAt") != null && !body.get("scheduledAt").toString().isBlank()) {
                try { o.setScheduledAt(LocalDateTime.parse(body.get("scheduledAt").toString())); }
                catch (Exception ignored) {}
            }
            if (body.get("technician") != null) o.setTechnician(str(body, "technician"));
            if (body.get("room")       != null) o.setRoom(str(body, "room"));
            if (body.get("radiologistId") != null)
                doctorRepo.findById(Long.valueOf(body.get("radiologistId").toString())).ifPresent(o::setRadiologist);
            o.setStatus(RadiologyOrder.Status.SCHEDULED);
            return ResponseEntity.ok(radRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/start-scan")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> startScan(@PathVariable Long id) {
        return radRepo.findById(id).map(o -> {
            o.setStatus(RadiologyOrder.Status.IN_PROGRESS);
            return ResponseEntity.ok(radRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/submit-report")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> submitReport(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return radRepo.findById(id).map(o -> {
            o.setFindings(str(body, "findings"));
            o.setImpression(str(body, "impression"));
            o.setRecommendation(str(body, "recommendation"));
            if (body.get("studyInstanceUid") != null) o.setStudyInstanceUid(str(body, "studyInstanceUid"));
            if (body.containsKey("criticalFinding")) {
                String critical = str(body, "criticalFinding");
                // Another finding than before: the doctor has to be told again
                if (critical == null || !critical.equals(o.getCriticalFinding())) { o.setCriticalToldTo(null); o.setCriticalToldBy(null); o.setCriticalToldAt(null); }
                o.setCriticalFinding(critical);
            }
            o.setStatus(RadiologyOrder.Status.REPORTED);
            return ResponseEntity.ok(radRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    /** A doctor was told about the critical finding of this scan. */
    @PostMapping("/orders/{id}/critical-told")
    @PreAuthorize(SIGN)
    public ResponseEntity<?> criticalTold(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        String toldTo = str(body, "toldTo");
        if (toldTo == null || toldTo.isBlank()) return ResponseEntity.badRequest().body("Enter who was told.");
        return radRepo.findById(id).map(o -> {
            o.setCriticalToldTo(toldTo);
            o.setCriticalToldBy(str(body, "toldBy"));
            o.setCriticalToldAt(LocalDateTime.now());
            return ResponseEntity.ok(radRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/verify")
    @PreAuthorize(SIGN)
    public ResponseEntity<?> verify(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return radRepo.findById(id).map(o -> {
            o.setStatus(RadiologyOrder.Status.VERIFIED);
            o.setVerifiedBy(str(body, "verifiedBy"));
            o.setVerifiedAt(java.time.LocalDateTime.now());
            o.setVerificationNotes(str(body, "verificationNotes"));
            return ResponseEntity.ok(radRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/approve")
    @PreAuthorize(SIGN)
    public ResponseEntity<?> approve(@PathVariable Long id, @RequestBody(required = false) Map<String, Object> body) {
        return radRepo.findById(id).map(o -> {
            o.setStatus(RadiologyOrder.Status.APPROVED);
            o.setApprovedBy(body != null ? str(body, "approvedBy") : null);
            o.setApprovedAt(java.time.LocalDateTime.now());
            return ResponseEntity.ok(radRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/deliver")
    @PreAuthorize(SIGN)
    public ResponseEntity<?> deliver(@PathVariable Long id) {
        return radRepo.findById(id).map(o -> {
            o.setStatus(RadiologyOrder.Status.DELIVERED);
            return ResponseEntity.ok(radRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/orders/{id}")
    @PreAuthorize("@perm.has('RADIOLOGY_DELETE')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (!radRepo.existsById(id)) return ResponseEntity.notFound().build();
        radRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("deleted", id));
    }

    private String str(Map<String, Object> body, String key) {
        return body.get(key) != null ? body.get(key).toString() : null;
    }
}
