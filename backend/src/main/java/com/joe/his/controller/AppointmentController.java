package com.joe.his.controller;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.DepartmentRepository;
import com.joe.his.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/appointments")
@RequiredArgsConstructor
public class AppointmentController {

    private final AppointmentRepository appointmentRepo;
    private final PatientRepository     patientRepo;
    private final DoctorRepository      doctorRepo;
    private final DepartmentRepository  deptRepo;

    @GetMapping
    public List<Appointment> getByDate(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        if (date != null) return appointmentRepo.findByAppointmentDate(date);
        return appointmentRepo.findAll();
    }

    @GetMapping("/patient/{patientId}")
    public List<Appointment> getByPatient(@PathVariable Long patientId) {
        return appointmentRepo.findByPatientId(patientId);
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        Appointment appt = new Appointment();
        appt.setAppointmentNumber(generateApptNumber());

        // Resolve patient by MRN
        String mrn = (String) body.get("patientMrn");
        if (mrn != null) {
            var patient = patientRepo.findByMrn(mrn);
            if (patient.isEmpty())
                return ResponseEntity.badRequest().body("Patient not found: " + mrn);
            appt.setPatient(patient.get());
        }

        // Resolve doctor
        if (body.get("doctor") instanceof Map<?,?> doc && doc.get("id") != null) {
            Long docId = Long.valueOf(doc.get("id").toString());
            doctorRepo.findById(docId).ifPresent(appt::setDoctor);
        }

        // Resolve department
        if (body.get("department") instanceof Map<?,?> dept && dept.get("id") != null) {
            Long deptId = Long.valueOf(dept.get("id").toString());
            deptRepo.findById(deptId).ifPresent(appt::setDepartment);
        }

        // Scalar fields
        if (body.get("appointmentDate") != null)
            appt.setAppointmentDate(LocalDate.parse((String) body.get("appointmentDate")));
        if (body.get("appointmentTime") != null)
            appt.setAppointmentTime(java.time.LocalTime.parse((String) body.get("appointmentTime")));

        appt.setVisitType((String) body.getOrDefault("visitType", "OPD"));
        appt.setPriority((String) body.getOrDefault("priority", "NORMAL"));
        appt.setReasonForVisit((String) body.get("reasonForVisit"));
        appt.setRemarks((String) body.get("remarks"));
        appt.setStatus(Appointment.Status.BOOKED);

        return ResponseEntity.ok(appointmentRepo.save(appt));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<Appointment> updateStatus(@PathVariable Long id,
                                                     @RequestParam Appointment.Status status) {
        return appointmentRepo.findById(id).map(a -> {
            a.setStatus(status);
            if (status == Appointment.Status.CHECKED_IN)
                a.setArrivalTime(java.time.LocalTime.now());
            return ResponseEntity.ok(appointmentRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    private String generateApptNumber() {
        String date  = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        long   count = appointmentRepo.count() + 1;
        return "APT" + date + String.format("%04d", count);
    }
}
