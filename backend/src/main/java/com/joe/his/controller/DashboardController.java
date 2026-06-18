package com.joe.his.controller;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final PatientRepository patientRepo;
    private final AppointmentRepository appointmentRepo;
    private final AdmissionRepository admissionRepo;

    @GetMapping("/stats")
    public Map<String, Long> stats() {
        LocalDate today = LocalDate.now();
        LocalDateTime startOfDay = today.atStartOfDay();
        LocalDateTime endOfDay = today.plusDays(1).atStartOfDay();

        long patientsToday   = patientRepo.countRegisteredBetween(startOfDay, endOfDay);
        long appointments    = appointmentRepo.findByAppointmentDate(today).size();
        long admitted        = admissionRepo.findByStatus(Admission.Status.ADMITTED).size();
        long pendingDischarge= admitted;

        return Map.of(
            "patientsToday",    patientsToday,
            "appointments",     appointments,
            "opdConsultations", 0L,
            "admissions",       admitted,
            "labOrders",        0L,
            "radiologyOrders",  0L,
            "pendingDischarge", pendingDischarge,
            "billingPending",   0L
        );
    }
}
