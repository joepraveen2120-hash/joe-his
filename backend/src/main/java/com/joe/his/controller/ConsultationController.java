package com.joe.his.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.clinical.Consultation;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.pharmacy.PharmacyOrder;
import com.joe.his.entity.pharmacy.PharmacyOrderItem;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.*;
import com.joe.his.service.Locks;
import com.joe.his.service.RecordNumbers;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/consultations")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('OPD_VIEW')")
public class ConsultationController {

    private final ConsultationRepository   consultationRepo;
    private final AppUserRepository        userRepo;
    private final DoctorRepository         doctorRepo;
    private final PatientRepository        patientRepo;
    private final AppointmentRepository    appointmentRepo;
    private final VitalsRepository         vitalsRepo;
    private final PharmacyOrderRepository  pharmacyOrderRepo;
    private final MedicineRepository       medicineRepo;
    private final RecordNumbers numbers;
    private final Locks                    locks;
    private final TransactionTemplate      transaction;
    private final ObjectMapper             objectMapper;

    // ── Queue: today's patients this doctor can see ───────────────────────────
    @GetMapping("/queue")
    public ResponseEntity<?> getQueue(Authentication auth) {
        AppUser user = userRepo.findByUsername(auth.getName()).orElse(null);
        if (user == null) return ResponseEntity.status(403).build();

        LocalDate today = LocalDate.now();

        if (user.getRole() == AppUser.Role.ADMIN) {
            return ResponseEntity.ok(consultationRepo.findTodayQueueAll(today));
        }

        if (user.getRole() == AppUser.Role.DOCTOR) {
            // Find the Doctor entity linked to this user by matching email or name
            Doctor doctor = findDoctorForUser(user);
            if (doctor == null) return ResponseEntity.ok(List.of());
            return ResponseEntity.ok(consultationRepo.findTodayQueueForDoctor(doctor.getId(), today));
        }

        return ResponseEntity.ok(List.of());
    }

    // ── Get consultation by appointment ───────────────────────────────────────
    @GetMapping("/appointment/{appointmentId}")
    public ResponseEntity<?> getByAppointment(@PathVariable Long appointmentId) {
        return consultationRepo.findByAppointmentId(appointmentId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.noContent().build()); // not started yet: that is no error
    }

    // ── Patient history (all past consultations) ──────────────────────────────
    @GetMapping("/patient/{patientId}/history")
    @PreAuthorize("@perm.seesConsultations()")
    public List<Consultation> getHistory(@PathVariable Long patientId) {
        return consultationRepo.findByPatientIdOrderByConsultedAtDesc(patientId);
    }

    // ── Latest vitals for a patient ───────────────────────────────────────────
    @GetMapping("/patient/{patientId}/vitals")
    @PreAuthorize("@perm.seesVitals()")
    public ResponseEntity<?> getLatestVitals(@PathVariable Long patientId) {
        var list = vitalsRepo.findByPatientIdOrderByRecordedAtDesc(patientId);
        return list.isEmpty() ? ResponseEntity.noContent().build() : ResponseEntity.ok(list.get(0));
    }

    // ── Save / update consultation ────────────────────────────────────────────
    @PostMapping
    @PreAuthorize("@perm.has('OPD_CREATE', 'OPD_EDIT')")
    public ResponseEntity<?> save(@RequestBody Map<String, Object> body, Authentication auth) {
        AppUser user = userRepo.findByUsername(auth.getName()).orElse(null);
        if (user == null) return ResponseEntity.status(403).build();

        Long appointmentId = body.get("appointmentId") != null
                ? Long.valueOf(body.get("appointmentId").toString()) : null;

        // Upsert: find existing or create new
        Consultation c = appointmentId != null
                ? consultationRepo.findByAppointmentId(appointmentId).orElse(new Consultation())
                : new Consultation();

        if (c.getId() == null) {
            // New — link patient, doctor, appointment
            Long patientId = Long.valueOf(body.get("patientId").toString());
            patientRepo.findById(patientId).ifPresent(c::setPatient);

            Doctor doctor = findDoctorForUser(user);
            if (doctor == null && body.get("doctorId") != null)
                doctor = doctorRepo.findById(Long.valueOf(body.get("doctorId").toString())).orElse(null);
            // Fall back to the appointment's doctor (e.g. admin acting on behalf of doctor)
            if (doctor == null && appointmentId != null) {
                var appt = appointmentRepo.findById(appointmentId).orElse(null);
                if (appt != null) doctor = appt.getDoctor();
            }
            if (doctor != null) c.setDoctor(doctor);

            if (appointmentId != null)
                appointmentRepo.findById(appointmentId).ifPresent(c::setAppointment);

            c.setConsultedAt(LocalDateTime.now());
        }

        // Map all fields
        c.setSubjective(str(body, "subjective"));
        c.setObjective(str(body, "objective"));
        c.setAssessment(str(body, "assessment"));
        c.setPlan(str(body, "plan"));
        c.setPastMedicalHistory(str(body, "pastMedicalHistory"));
        c.setFamilyHistory(str(body, "familyHistory"));
        c.setSurgicalHistory(str(body, "surgicalHistory"));
        c.setIcd10Code(str(body, "icd10Code"));
        c.setDiagnosisDescription(str(body, "diagnosisDescription"));
        c.setTreatmentPlan(str(body, "treatmentPlan"));
        c.setPrescription(str(body, "prescription"));
        c.setAdvice(str(body, "advice"));

        if (body.get("followUpDate") != null && !body.get("followUpDate").toString().isBlank())
            c.setFollowUpDate(LocalDate.parse(body.get("followUpDate").toString()));

        boolean complete = "COMPLETED".equals(body.get("status"));
        c.setStatus(complete ? Consultation.Status.COMPLETED : Consultation.Status.DRAFT);

        // If completing, mark appointment COMPLETED
        if (complete && c.getAppointment() != null) {
            Appointment appt = c.getAppointment();
            appt.setStatus(Appointment.Status.COMPLETED);
            appointmentRepo.save(appt);
        }

        Consultation saved = consultationRepo.save(c);

        // Sync prescription → Pharmacy queue
        transaction.executeWithoutResult(t -> syncPharmacyOrder(saved));

        return ResponseEntity.ok(saved);
    }

    // ── Sync OPD prescription to Pharmacy queue ───────────────────────────────
    private void syncPharmacyOrder(Consultation c) {
        if (c.getPrescription() == null || c.getPrescription().isBlank()) return;

        List<Map<String, Object>> rxRows;
        try {
            rxRows = objectMapper.readValue(c.getPrescription(), new TypeReference<>() {});
        } catch (Exception e) { return; }

        if (rxRows == null || rxRows.isEmpty()) return;

        String consultationKey = "CONSULT-" + c.getId();

        // Find or create PharmacyOrder for this consultation
        // Locked, so that an order being dispensed right now is not set back to PENDING
        Long orderId = pharmacyOrderRepo.findIdByConsultationId(consultationKey).orElse(null);
        if (orderId != null) locks.pharmacyOrder(orderId);
        PharmacyOrder order = orderId == null ? null : pharmacyOrderRepo.findById(orderId).orElse(null);

        boolean isNew = order == null;

        if (isNew) {
            if (c.getStatus() != Consultation.Status.COMPLETED &&
                c.getStatus() != Consultation.Status.DRAFT) return; // only DRAFT or COMPLETED
            order = new PharmacyOrder();
            order.setStatus(PharmacyOrder.Status.PENDING);
            order.setConsultationId(consultationKey);
            if (c.getPatient() != null) order.setPatient(c.getPatient());
            if (c.getDoctor()  != null) order.setDoctor(c.getDoctor());
            order.setNotes("OPD Prescription — " + (c.getDiagnosisDescription() != null ? c.getDiagnosisDescription() : ""));
        }

        // Only update items if order is still PENDING (not yet verified/dispensed)
        if (order.getStatus() != PharmacyOrder.Status.PENDING) return;

        order.getItems().clear();

        for (Map<String, Object> row : rxRows) {
            String drugName = str(row, "drugName");
            if (drugName == null || drugName.isBlank()) continue;

            PharmacyOrderItem item = new PharmacyOrderItem();
            item.setOrder(order);
            item.setMedicineName(drugName);
            item.setDose(str(row, "strength"));
            item.setInstructions(str(row, "indication"));

            // directions format: "frequency | duration" (e.g. "Once daily (OD) | 5 days")
            String directions = str(row, "directions");
            if (directions != null && directions.contains("|")) {
                String[] parts = directions.split("\\|", 2);
                item.setFrequency(parts[0].trim());
                item.setDuration(parts[1].trim());
            } else {
                item.setFrequency(directions);
            }

            // quantity field → quantityPrescribed (parse leading integer)
            String qty = str(row, "quantity");
            if (qty != null) {
                try {
                    item.setQuantityPrescribed(Integer.parseInt(qty.trim().split("\\s+")[0]));
                } catch (NumberFormatException ignored) {
                    item.setQuantityPrescribed(1);
                }
            } else {
                item.setQuantityPrescribed(1);
            }

            // Try to auto-link medicine from master by name
            medicineRepo.findAll().stream()
                .filter(m -> m.getMedicineName().equalsIgnoreCase(drugName))
                .findFirst()
                .ifPresent(med -> {
                    item.setMedicine(med);
                    item.setUnitPrice(med.getSellingPrice() != null ? med.getSellingPrice() : med.getUnitPrice());
                });

            order.getItems().add(item);
        }

        if (isNew) numbers.save(RecordNumbers.Kind.PHARMACY_ORDER, order, PharmacyOrder::setOrderNumber, pharmacyOrderRepo);
        else pharmacyOrderRepo.save(order);
    }

    // ── All appointments history (for history view, not queue) ───────────────
    @GetMapping("/history")
    public ResponseEntity<?> getAllHistory(
            @RequestParam(required = false) String date,
            Authentication auth) {
        AppUser user = userRepo.findByUsername(auth.getName()).orElse(null);
        if (user == null) return ResponseEntity.status(403).build();

        // If a specific date is requested, reuse the queue queries
        if (date != null && !date.isBlank()) {
            try {
                LocalDate d = LocalDate.parse(date);
                if (user.getRole() == AppUser.Role.ADMIN)
                    return ResponseEntity.ok(consultationRepo.findTodayQueueAll(d));
                Doctor doctor = findDoctorForUser(user);
                if (doctor != null)
                    return ResponseEntity.ok(consultationRepo.findTodayQueueForDoctor(doctor.getId(), d));
                return ResponseEntity.ok(List.of());
            } catch (Exception e) { /* fall through to full history */ }
        }

        // No date = full history
        if (user.getRole() == AppUser.Role.ADMIN)
            return ResponseEntity.ok(consultationRepo.findAllHistory());
        Doctor doctor = findDoctorForUser(user);
        if (doctor != null)
            return ResponseEntity.ok(consultationRepo.findHistoryForDoctor(doctor.getId()));
        return ResponseEntity.ok(List.of());
    }

    // ── Match AppUser(DOCTOR) → Doctor master entity by email or name ─────────
    private Doctor findDoctorForUser(AppUser user) {
        return doctorRepo.findAll().stream()
                .filter(d -> {
                    if (user.getEmail() != null && user.getEmail().equalsIgnoreCase(d.getEmail()))
                        return true;
                    return (user.getFirstName() + " " + user.getLastName())
                            .equalsIgnoreCase(d.getFirstName() + " " + d.getLastName());
                })
                .findFirst().orElse(null);
    }

    private String str(Map<String, Object> body, String key) {
        return body.get(key) != null ? body.get(key).toString() : null;
    }
}
