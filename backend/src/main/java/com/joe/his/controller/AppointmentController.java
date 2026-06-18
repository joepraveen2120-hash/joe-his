package com.joe.his.controller;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.repository.AppointmentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;

@RestController
@RequestMapping("/api/appointments")
@RequiredArgsConstructor
public class AppointmentController {

    private final AppointmentRepository appointmentRepo;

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
    public ResponseEntity<Appointment> create(@RequestBody Appointment appointment) {
        appointment.setAppointmentNumber(generateApptNumber());
        return ResponseEntity.ok(appointmentRepo.save(appointment));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<Appointment> updateStatus(@PathVariable Long id,
                                                     @RequestParam Appointment.Status status) {
        return appointmentRepo.findById(id).map(a -> {
            a.setStatus(status);
            return ResponseEntity.ok(appointmentRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }

    private String generateApptNumber() {
        String date = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        long count = appointmentRepo.count() + 1;
        return "APT" + date + String.format("%04d", count);
    }
}
