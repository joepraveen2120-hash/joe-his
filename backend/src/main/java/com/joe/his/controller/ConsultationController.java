package com.joe.his.controller;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.clinical.Consultation;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/consultations")
@RequiredArgsConstructor
public class ConsultationController {

    private final ConsultationRepository consultationRepo;
    private final AppUserRepository      userRepo;
    private final DoctorRepository       doctorRepo;
    private final PatientRepository      patientRepo;
    private final AppointmentRepository  appointmentRepo;
    private final VitalsRepository       vitalsRepo;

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
                .orElse(ResponseEntity.notFound().build());
    }

    // ── Patient history (all past consultations) ──────────────────────────────
    @GetMapping("/patient/{patientId}/history")
    public List<Consultation> getHistory(@PathVariable Long patientId) {
        return consultationRepo.findByPatientIdOrderByConsultedAtDesc(patientId);
    }

    // ── Latest vitals for a patient ───────────────────────────────────────────
    @GetMapping("/patient/{patientId}/vitals")
    public ResponseEntity<?> getLatestVitals(@PathVariable Long patientId) {
        var list = vitalsRepo.findByPatientIdOrderByRecordedAtDesc(patientId);
        return list.isEmpty() ? ResponseEntity.notFound().build() : ResponseEntity.ok(list.get(0));
    }

    // ── Save / update consultation ────────────────────────────────────────────
    @PostMapping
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
            if (doctor == null && user.getRole() == AppUser.Role.ADMIN && body.get("doctorId") != null)
                doctor = doctorRepo.findById(Long.valueOf(body.get("doctorId").toString())).orElse(null);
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

        return ResponseEntity.ok(consultationRepo.save(c));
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
