package com.joe.his.controller;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.repository.ConsultationRepository;
import com.joe.his.repository.LabOrderRepository;
import com.joe.his.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
public class DashboardController {

    private final PatientRepository     patientRepo;
    private final AppointmentRepository appointmentRepo;
    private final AdmissionRepository   admissionRepo;
    private final LabOrderRepository    labOrderRepo;
    private final ConsultationRepository consultationRepo;

    @GetMapping("/stats")
    public Map<String, Object> stats() {
        LocalDate today = LocalDate.now();
        LocalDateTime startOfDay = today.atStartOfDay();
        LocalDateTime endOfDay   = today.plusDays(1).atStartOfDay();

        long patientsToday    = patientRepo.countRegisteredBetween(startOfDay, endOfDay);
        long appointments     = appointmentRepo.findByAppointmentDate(today).size();
        long admitted         = admissionRepo.findByStatus(Admission.Status.ADMITTED).size();
        long opdConsultations = consultationRepo.findTodayQueueAll(today).size();
        long labPending       = labOrderRepo.findByStatusInOrderByIdDesc(
                List.of(LabOrder.Status.ORDERED, LabOrder.Status.PROCESSING)).size();
        long labCritical      = labOrderRepo.findUnacknowledgedCritical().size();
        long prescriptions    = consultationRepo.findTodayQueueAll(today)
                .stream().filter(a -> a.getStatus() == com.joe.his.entity.appointment.Appointment.Status.COMPLETED).count();
        long totalPatients    = patientRepo.count();
        long bedsOccupied     = admitted;

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("patientsToday",    patientsToday);
        result.put("appointments",     appointments);
        result.put("opdConsultations", opdConsultations);
        result.put("admissions",       admitted);
        result.put("bedsOccupied",     bedsOccupied);
        result.put("labOrders",        labPending);
        result.put("labCritical",      labCritical);
        result.put("prescriptions",    prescriptions);
        result.put("totalPatients",    totalPatients);
        return result;
    }

    @GetMapping("/monthly-trend")
    public List<Map<String, Object>> monthlyTrend() {
        LocalDate today = LocalDate.now();
        List<Map<String, Object>> result = new ArrayList<>();
        for (int i = 5; i >= 0; i--) {
            LocalDate month = today.minusMonths(i);
            LocalDate start = month.withDayOfMonth(1);
            LocalDate end   = start.plusMonths(1);

            long opd  = appointmentRepo.findByDateBetween(start, end.minusDays(1)).size();
            long ipd  = admissionRepo.findByStatus(Admission.Status.ADMITTED).stream()
                    .filter(a -> {
                        LocalDateTime ad = a.getAdmissionDate();
                        return ad != null && !ad.toLocalDate().isBefore(start) && ad.toLocalDate().isBefore(end);
                    }).count();
            long emg  = appointmentRepo.findByDateBetween(start, end.minusDays(1)).stream()
                    .filter(a -> "EMERGENCY".equalsIgnoreCase(a.getPriority())).count();

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("month", month.getMonth().getDisplayName(java.time.format.TextStyle.SHORT, java.util.Locale.ENGLISH));
            row.put("opd",   opd);
            row.put("ipd",   ipd);
            row.put("emer",  emg);
            result.add(row);
        }
        return result;
    }
}
