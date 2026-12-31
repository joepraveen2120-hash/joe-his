package com.joe.his.controller;

import com.joe.his.entity.Notification;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.LabOrderRepository;
import com.joe.his.repository.NotificationRepository;
import com.joe.his.repository.PatientRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.RecordNumbers;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/lab")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('LAB_VIEW')")
public class LabController {

    private static final String EDIT = "@perm.has('LAB_EDIT')";
    /** The laboratory enters and checks a result, a doctor approves it. */
    private static final String DOCTOR = "@perm.doctorWith('LAB_VIEW')";

    private final LabOrderRepository   labRepo;
    private final PatientRepository    patientRepo;
    private final DoctorRepository     doctorRepo;
    private final NotificationRepository notifRepo;
    private final AppUserRepository    userRepo;
    private final RecordNumbers numbers;
    private final PermissionGuard perm;

    // ── List / filter ─────────────────────────────────────────────────────────

    @GetMapping("/orders")
    public List<LabOrder> getAll(
            @RequestParam(defaultValue = "false") boolean open,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (open) return labRepo.findOpen();
        List<LabOrder> list;
        if (from != null || to != null) {
            LocalDateTime f = from != null ? from.atStartOfDay() : LocalDate.of(2000,1,1).atStartOfDay();
            LocalDateTime t = to   != null ? to.atTime(23,59,59) : LocalDate.now().atTime(23,59,59);
            list = labRepo.findByOrderedAtBetween(f, t);
        } else {
            list = labRepo.findAllByOrderByIdDesc();
        }
        if (status != null && !status.isBlank() && !status.equals("ALL")) {
            try {
                LabOrder.Status s = LabOrder.Status.valueOf(status);
                list = list.stream().filter(o -> o.getStatus() == s).toList();
            } catch (IllegalArgumentException ignored) {}
        }
        return list;
    }

    @GetMapping("/orders/patient/{patientId}")
    @PreAuthorize("@perm.seesLabResults()")
    public List<LabOrder> getByPatient(@PathVariable Long patientId) {
        return labRepo.findByPatientIdOrderByIdDesc(patientId);
    }

    @GetMapping("/orders/{id}")
    public ResponseEntity<?> getById(@PathVariable Long id) {
        return labRepo.findById(id).map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /** By the number on the order (LAB-…) or on the label of the sample (SPEC-…). */
    @GetMapping("/orders/number/{number}")
    public ResponseEntity<?> getByNumber(@PathVariable String number) {
        return ResponseEntity.of(labRepo.findByOrderNumber(number.trim().toUpperCase().replaceFirst("^SPEC-", "LAB-")));
    }

    @GetMapping("/orders/critical/unacknowledged")
    public List<LabOrder> getUnacknowledgedCritical() {
        return labRepo.findUnacknowledgedCritical();
    }

    /** The figure under the title of the page. */
    @GetMapping("/today")
    public Map<String, Long> today() { return Map.of("released", labRepo.countByReleasedAtGreaterThanEqual(LocalDate.now().atStartOfDay())); }

    // ── Create order ──────────────────────────────────────────────────────────

    @PostMapping("/orders")
    @PreAuthorize("@perm.has('LAB_CREATE')")
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        LabOrder o = new LabOrder();

        Long patientId = body.get("patientId") != null ? Long.valueOf(body.get("patientId").toString()) : null;
        if (patientId == null) return ResponseEntity.badRequest().body("patientId required");
        if (str(body, "testName") == null || str(body, "testName").isBlank()) return ResponseEntity.badRequest().body("Choose a test.");
        patientRepo.findById(patientId).ifPresent(o::setPatient);

        if (body.get("doctorId") != null)
            doctorRepo.findById(Long.valueOf(body.get("doctorId").toString())).ifPresent(o::setDoctor);

        o.setTestCategory(str(body, "testCategory"));
        o.setTestName(str(body, "testName"));
        o.setPriority(body.get("priority") != null ? body.get("priority").toString() : "ROUTINE");
        o.setClinicalNotes(str(body, "clinicalNotes"));
        o.setBillingType(str(body, "billingType"));
        o.setInsuranceProvider(str(body, "insuranceProvider"));

        // Default status flow based on billing type
        if ("INSURANCE".equals(o.getBillingType())) {
            o.setStatus(LabOrder.Status.PENDING_PAYMENT);
        } else if ("CASH".equals(o.getBillingType())) {
            o.setStatus(LabOrder.Status.PENDING_PAYMENT);
        } else {
            // If no billing type (e.g. ordered from OPD), go directly to COLLECTION_PENDING
            o.setStatus(LabOrder.Status.COLLECTION_PENDING);
        }

        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.LAB_ORDER, o, LabOrder::setOrderNumber, labRepo));
    }

    // ── Update (generic field + status transitions) ───────────────────────────

    @PutMapping("/orders/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        if (List.of("VALIDATED", "APPROVED").contains(String.valueOf(body.get("status"))) && !perm.doctorWith("LAB_VIEW"))
            throw new AccessDeniedException("Only a doctor validates and approves results");
        return labRepo.findById(id).map(o -> {
            // Basic fields
            if (body.get("testCategory")     != null) o.setTestCategory(str(body, "testCategory"));
            if (body.get("testName")         != null) o.setTestName(str(body, "testName"));
            if (body.get("priority")         != null) o.setPriority(str(body, "priority"));
            if (body.get("clinicalNotes")    != null) o.setClinicalNotes(str(body, "clinicalNotes"));
            if (body.get("billingType")      != null) o.setBillingType(str(body, "billingType"));
            if (body.get("insuranceProvider")!= null) o.setInsuranceProvider(str(body, "insuranceProvider"));
            if (body.get("authorizationCode")!= null) o.setAuthorizationCode(str(body, "authorizationCode"));

            // Sample collection
            if (body.get("sampleType")       != null) o.setSampleType(str(body, "sampleType"));
            if (body.get("collectedBy")      != null) o.setCollectedBy(str(body, "collectedBy"));
            if (body.get("barcode")          != null) o.setBarcode(str(body, "barcode"));
            if (body.get("specimenNumber")   != null) o.setSpecimenNumber(str(body, "specimenNumber"));
            if (body.get("collectionDate")   != null && !body.get("collectionDate").toString().isBlank())
                o.setCollectionDate(LocalDateTime.parse(body.get("collectionDate").toString()));

            // Sample receipt
            if (body.get("receivedBy")       != null) o.setReceivedBy(str(body, "receivedBy"));
            if (body.get("sampleCondition")  != null) o.setSampleCondition(str(body, "sampleCondition"));
            if (body.get("rejectionReason")  != null) o.setRejectionReason(str(body, "rejectionReason"));

            // Processing
            if (body.get("processingMethod") != null) o.setProcessingMethod(str(body, "processingMethod"));
            if (body.get("analyzerUsed")     != null) o.setAnalyzerUsed(str(body, "analyzerUsed"));

            // Result. A critical value that is another one than before has to be told again.
            boolean changed = body.get("result") != null && o.getResult() != null && !o.getResult().equals(str(body, "result"));
            if (changed) { o.setCriticalAcknowledgedBy(null); o.setCriticalAcknowledgedAt(null); o.setCriticalToldBy(null); }
            if (body.get("result")           != null) o.setResult(str(body, "result"));
            if (body.get("unit")             != null) o.setUnit(str(body, "unit"));
            if (body.get("referenceRange")   != null) o.setReferenceRange(str(body, "referenceRange"));
            if (body.get("remarks")          != null) o.setRemarks(str(body, "remarks"));

            // Technical verification
            if (body.get("technician")       != null) o.setTechnician(str(body, "technician"));
            if (body.get("techNotes")        != null) o.setTechNotes(str(body, "techNotes"));

            // Medical validation
            if (body.get("pathologist")      != null) o.setPathologist(str(body, "pathologist"));
            if (body.get("validationNotes")  != null) o.setValidationNotes(str(body, "validationNotes"));

            // Approval
            if (body.get("approvedBy")       != null) o.setApprovedBy(str(body, "approvedBy"));

            // Doctor review
            if (body.get("doctorReviewNotes")!= null) o.setDoctorReviewNotes(str(body, "doctorReviewNotes"));

            // Critical
            if (body.get("isCritical")       != null) o.setIsCritical(Boolean.valueOf(body.get("isCritical").toString()));
            if (body.get("criticalMessage")  != null) o.setCriticalMessage(str(body, "criticalMessage"));
            if (body.get("criticalAcknowledgedBy") != null) {
                o.setCriticalAcknowledgedBy(str(body, "criticalAcknowledgedBy"));
                o.setCriticalAcknowledgedAt(LocalDateTime.now());
            }

            // Status transition + auto-timestamps
            if (body.get("status") != null) {
                try {
                    LabOrder.Status newStatus = LabOrder.Status.valueOf(body.get("status").toString());
                    o.setStatus(newStatus);
                    switch (newStatus) {
                        case RECEIVED   -> { o.setReceivedAt(LocalDateTime.now()); if (o.getReceivedBy() == null) o.setReceivedBy("Lab Staff"); }
                        case REJECTED   -> o.setRejectedAt(LocalDateTime.now());
                        case PROCESSING, TESTING -> o.setTestStartedAt(LocalDateTime.now());
                        case RESULT_ENTERED -> { o.setResultEnteredAt(LocalDateTime.now()); o.setResultEnteredBy(perm.currentUser().map(LabController::nameOf).orElse(null)); }
                        case VERIFIED   -> o.setTechVerifiedAt(LocalDateTime.now());
                        case VALIDATED  -> o.setMedValidatedAt(LocalDateTime.now());
                        case APPROVED   -> o.setApprovedAt(LocalDateTime.now());
                        case RELEASED   -> { o.setReleasedAt(LocalDateTime.now()); o.setDoctorReviewedAt(LocalDateTime.now()); }
                        default -> {}
                    }
                } catch (IllegalArgumentException ignored) {}
            }

            if (body.get("doctorId") != null)
                doctorRepo.findById(Long.valueOf(body.get("doctorId").toString())).ifPresent(o::setDoctor);

            return ResponseEntity.ok(labRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Dedicated action endpoints ────────────────────────────────────────────

    @PostMapping("/orders/{id}/authorize")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> authorize(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return labRepo.findById(id).map(o -> {
            o.setAuthorizationCode(str(body, "authorizationCode"));
            o.setStatus(LabOrder.Status.AUTHORIZED);
            return ResponseEntity.ok(labRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/collect")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> collect(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return labRepo.findById(id).map(o -> {
            o.setSampleType(str(body, "sampleType"));
            o.setCollectedBy(str(body, "collectedBy"));
            o.setCollectionDate(str(body, "collectionDate") != null ? LocalDateTime.parse(str(body, "collectionDate")) : LocalDateTime.now());
            // Auto-generate specimen number and barcode
            String spec = "SPEC-" + o.getOrderNumber().replace("LAB-", "");
            o.setSpecimenNumber(spec);
            o.setBarcode(spec);
            o.setStatus(LabOrder.Status.COLLECTED);
            return ResponseEntity.ok(labRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/receive")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> receive(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return labRepo.findById(id).map(o -> {
            String condition = str(body, "sampleCondition");
            o.setSampleCondition(condition);
            o.setReceivedBy(str(body, "receivedBy"));
            o.setReceivedAt(LocalDateTime.now());
            boolean rejected = condition != null &&
                !condition.equals("ACCEPTABLE") && !condition.equals("GOOD");
            if (rejected) {
                o.setRejectionReason(str(body, "rejectionReason"));
                o.setRejectedAt(LocalDateTime.now());
                o.setStatus(LabOrder.Status.REJECTED);
            } else {
                o.setStatus(LabOrder.Status.RECEIVED);
            }
            return ResponseEntity.ok(labRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/verify")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> verify(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return labRepo.findById(id).map(o -> {
            o.setTechnician(str(body, "technician"));
            o.setTechNotes(str(body, "techNotes"));
            o.setTechVerifiedAt(LocalDateTime.now());
            o.setStatus(LabOrder.Status.VERIFIED);
            LabOrder saved = labRepo.save(o);

            // Notify the referring doctor — wrapped in try-catch so a notification
            // failure never rolls back or blocks the verify response
            try {
                if (saved.getDoctor() != null) {
                    com.joe.his.entity.master.Doctor doc = saved.getDoctor();
                    java.util.Optional<AppUser> docUserOpt = (doc.getEmail() != null && !doc.getEmail().isBlank())
                            ? userRepo.findByEmailOrderById(doc.getEmail()).stream()
                                .filter(u -> u.getRole() == AppUser.Role.DOCTOR || u.getRole() == AppUser.Role.ADMIN)
                                .findFirst()
                            : java.util.Optional.empty();
                    if (docUserOpt.isEmpty()) {
                        List<AppUser> byName = userRepo.findByRoleAndFirstNameAndLastNameOrderById(
                                AppUser.Role.DOCTOR, doc.getFirstName(), doc.getLastName());
                        if (!byName.isEmpty()) docUserOpt = java.util.Optional.of(byName.get(0));
                    }
                    if (docUserOpt.isEmpty()) {
                        docUserOpt = userRepo.findAll().stream()
                                .filter(u -> doc.getFirstName().equalsIgnoreCase(u.getFirstName())
                                        && doc.getLastName().equalsIgnoreCase(u.getLastName()))
                                .findFirst();
                    }
                    if (docUserOpt.isPresent()) {
                        String patientName = saved.getPatient() != null
                                ? saved.getPatient().getFirstName() + " " + saved.getPatient().getLastName()
                                : "a patient";
                        notifRepo.save(Notification.builder()
                                .recipientUserId(docUserOpt.get().getId())
                                .type("LAB_RESULT_VERIFIED")
                                .message("Lab result verified for " + patientName
                                        + " — " + saved.getTestName()
                                        + ". Verified by " + saved.getTechnician() + ". Please review.")
                                .linkType("LAB_ORDER")
                                .linkId(saved.getId())
                                .build());
                    }
                }
            } catch (Exception ex) {
                // Notification failure must not affect verify response
                ex.printStackTrace();
                System.err.println("Notification error on verify: " + ex.getClass().getName() + ": " + ex.getMessage());
            }

            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/validate")
    @PreAuthorize(DOCTOR)
    public ResponseEntity<?> validate(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return labRepo.findById(id).map(o -> {
            o.setPathologist(str(body, "pathologist"));
            o.setValidationNotes(str(body, "validationNotes"));
            o.setMedValidatedAt(LocalDateTime.now());
            o.setStatus(LabOrder.Status.VALIDATED);
            return ResponseEntity.ok(labRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/approve")
    @PreAuthorize(DOCTOR)
    public ResponseEntity<?> approve(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return labRepo.findById(id).map(o -> {
            o.setApprovedBy(str(body, "approvedBy"));
            o.setApprovedAt(LocalDateTime.now());
            o.setStatus(LabOrder.Status.APPROVED);
            return ResponseEntity.ok(labRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/release")
    @PreAuthorize("@perm.has('LAB_EDIT') or @perm.doctorWith('LAB_VIEW')")
    public ResponseEntity<?> release(@PathVariable Long id) {
        return labRepo.findById(id).map(o -> {
            o.setReleasedAt(LocalDateTime.now());
            o.setDoctorReviewedAt(LocalDateTime.now());
            o.setStatus(LabOrder.Status.RELEASED);
            return ResponseEntity.ok(labRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/orders/{id}/acknowledge-critical")
    public ResponseEntity<?> acknowledgeCritical(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        if (str(body, "acknowledgedBy") == null || str(body, "acknowledgedBy").isBlank()) return ResponseEntity.badRequest().body("Enter who was told.");
        return labRepo.findById(id).map(o -> {
            o.setCriticalAcknowledgedBy(str(body, "acknowledgedBy"));
            o.setCriticalToldBy(str(body, "toldBy"));
            if (str(body, "remarks") != null) o.setRemarks(str(body, "remarks"));
            o.setCriticalAcknowledgedAt(LocalDateTime.now());
            return ResponseEntity.ok(labRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Delete ────────────────────────────────────────────────────────────────

    @DeleteMapping("/orders/{id}")
    @PreAuthorize("@perm.has('LAB_DELETE')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (!labRepo.existsById(id)) return ResponseEntity.notFound().build();
        labRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("deleted", id));
    }

    private static String nameOf(AppUser u) {
        String name = ((u.getFirstName() == null ? "" : u.getFirstName()) + " " + (u.getLastName() == null ? "" : u.getLastName())).trim();
        return name.isEmpty() ? u.getUsername() : name;
    }

    private String str(Map<String, Object> body, String key) {
        return body.get(key) != null ? body.get(key).toString() : null;
    }
}
