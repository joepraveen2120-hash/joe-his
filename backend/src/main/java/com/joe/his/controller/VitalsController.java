package com.joe.his.controller;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.clinical.Vitals;
import com.joe.his.entity.patient.Patient;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.VitalsRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/vitals")
@RequiredArgsConstructor
@PreAuthorize("@perm.seesVitals()")
public class VitalsController {

    private final VitalsRepository vitalsRepo;
    private final PatientRepository patientRepo;
    private final AppointmentRepository appointmentRepo;

    @GetMapping("/appointment/{appointmentId}")
    public ResponseEntity<Vitals> getByAppointment(@PathVariable Long appointmentId) {
        return vitalsRepo.findTopByAppointmentIdOrderByRecordedAtDesc(appointmentId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.noContent().build()); // not measured yet: that is no error
    }

    @GetMapping("/patient/{patientId}")
    public List<Vitals> getByPatient(@PathVariable Long patientId) {
        return vitalsRepo.findByPatientIdOrderByRecordedAtDescIdDesc(patientId);
    }

    @PostMapping
    @PreAuthorize("@perm.has('TRIAGE_CREATE', 'TRIAGE_EDIT')")
    public ResponseEntity<?> save(@RequestBody Map<String, Object> body) {
        Long patientId = Long.valueOf(body.get("patientId").toString());
        Patient patient = patientRepo.findById(patientId).orElse(null);
        if (patient == null) return ResponseEntity.badRequest().body("Patient not found");

        Vitals v = new Vitals();
        v.setPatient(patient);
        v.setRecordedAt(LocalDateTime.now());

        if (body.get("appointmentId") != null) {
            appointmentRepo.findById(Long.valueOf(body.get("appointmentId").toString()))
                    .ifPresent(a -> {
                        v.setAppointment(a);
                        // Advance appointment status to IN_PROGRESS
                        if (a.getStatus() == Appointment.Status.CHECKED_IN) {
                            a.setStatus(Appointment.Status.IN_PROGRESS);
                            appointmentRepo.save(a);
                        }
                    });
        }

        setDecimal(v, body, "height");
        setDecimal(v, body, "weight");
        setDecimal(v, body, "temperature");
        setDecimal(v, body, "bloodSugar");

        // Auto-calculate BMI if height and weight present
        if (v.getHeight() != null && v.getWeight() != null && v.getHeight().compareTo(BigDecimal.ZERO) > 0) {
            BigDecimal heightM = v.getHeight().divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP);
            BigDecimal bmi = v.getWeight().divide(heightM.multiply(heightM), 1, RoundingMode.HALF_UP);
            v.setBmi(bmi);
        }
        if (body.get("bmi") != null && !body.get("bmi").toString().isBlank()) {
            v.setBmi(new BigDecimal(body.get("bmi").toString()));
        }

        if (body.get("pulseRate") != null && !body.get("pulseRate").toString().isBlank())
            v.setPulseRate(Integer.valueOf(body.get("pulseRate").toString()));
        if (body.get("respirationRate") != null && !body.get("respirationRate").toString().isBlank())
            v.setRespirationRate(Integer.valueOf(body.get("respirationRate").toString()));
        if (body.get("spo2") != null && !body.get("spo2").toString().isBlank())
            v.setSpo2(Integer.valueOf(body.get("spo2").toString()));
        if (body.get("painScore") != null && !body.get("painScore").toString().isBlank())
            v.setPainScore(Integer.valueOf(body.get("painScore").toString()));

        if (body.get("bloodPressure") != null) v.setBloodPressure(body.get("bloodPressure").toString());
        if (body.get("chiefComplaint") != null) v.setChiefComplaint(body.get("chiefComplaint").toString());
        if (body.get("allergies") != null) v.setAllergies(body.get("allergies").toString());
        if (body.get("riskAssessment") != null) v.setRiskAssessment(body.get("riskAssessment").toString());

        // Extended clinical history
        if (body.get("symptomDuration") != null) v.setSymptomDuration(body.get("symptomDuration").toString());
        if (body.get("symptomOnset") != null) v.setSymptomOnset(body.get("symptomOnset").toString());
        if (body.get("associatedSymptoms") != null) v.setAssociatedSymptoms(body.get("associatedSymptoms").toString());
        if (body.get("pastMedicalHistory") != null) v.setPastMedicalHistory(body.get("pastMedicalHistory").toString());
        if (body.get("currentMedications") != null) v.setCurrentMedications(body.get("currentMedications").toString());
        if (body.get("smokingStatus") != null) v.setSmokingStatus(body.get("smokingStatus").toString());
        if (body.get("alcoholUse") != null) v.setAlcoholUse(body.get("alcoholUse").toString());
        if (body.get("familyHistory") != null) v.setFamilyHistory(body.get("familyHistory").toString());

        return ResponseEntity.ok(vitalsRepo.save(v));
    }

    private void setDecimal(Vitals v, Map<String, Object> body, String key) {
        if (body.get(key) != null && !body.get(key).toString().isBlank()) {
            BigDecimal val = new BigDecimal(body.get(key).toString());
            switch (key) {
                case "height"      -> v.setHeight(val);
                case "weight"      -> v.setWeight(val);
                case "temperature" -> v.setTemperature(val);
                case "bloodSugar"  -> v.setBloodSugar(val);
            }
        }
    }
}
