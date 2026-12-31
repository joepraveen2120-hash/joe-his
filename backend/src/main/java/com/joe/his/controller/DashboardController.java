package com.joe.his.controller;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.clinical.Consultation;
import com.joe.his.entity.master.Department;
import com.joe.his.repository.*;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.HomeService;
import com.joe.his.service.billing.BillingWorklistService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.security.access.prepost.PreAuthorize;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('DASHBOARD_VIEW')")
public class DashboardController {

    private final PatientRepository     patientRepo;
    private final AppointmentRepository appointmentRepo;
    private final AdmissionRepository   admissionRepo;
    private final LabOrderRepository    labOrderRepo;
    private final ConsultationRepository consultationRepo;
    private final BillingWorklistService billing;
    private final HomeService           home;
    private final PermissionGuard       perm;

    /** The numbers in the menu: how much waits on each page this user can open. */
    @GetMapping("/counts")
    @PreAuthorize("@perm.signedIn()")
    public Map<String, Long> counts() { return home.counts(); }

    /** Everything on the home page. Money only for those who may see the bills, names only for those who work with the patients. */
    @GetMapping("/stats")
    public Map<String, Object> stats() {
        LocalDate today = LocalDate.now();
        LocalDateTime midnight = today.atStartOfDay(), tomorrow = midnight.plusDays(1);

        List<Appointment> booked = appointmentRepo.findByAppointmentDateOrderById(today).stream().filter(a -> a.getStatus() != Appointment.Status.CANCELLED).toList();
        List<Appointment> came = consultationRepo.findTodayQueueAll(today);
        List<Admission> inHouse = admissionRepo.findInHouse();
        List<Appointment> mine = perm.currentDoctor().map(me -> booked.stream().filter(a -> a.getDoctor().getId().equals(me.getId())).toList()).orElse(booked);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("patientsToday",     patientRepo.countRegisteredBetween(midnight, tomorrow));
        result.put("patientsYesterday", patientRepo.countRegisteredBetween(midnight.minusDays(1), midnight));
        result.put("totalPatients",     patientRepo.count());
        result.put("visits",            visits(mine));
        result.put("averageWait",       averageWait(consultationRepo.findByConsultedAtBetweenOrderById(midnight, tomorrow)));
        result.put("admittedToday",     admissionRepo.findByAdmissionDateBetweenOrderById(midnight, tomorrow).stream().filter(a -> a.getStatus() != Admission.Status.PENDING).count());
        result.put("labCritical",       labOrderRepo.findUnacknowledgedCritical().size());
        result.put("wards",             home.wards());
        result.put("departments",       departments(inHouse, came));
        result.put("days",              home.days(14));
        result.put("clinics",           home.clinics());
        result.put("bedRequests",       home.bedRequests());
        result.put("myInpatients",      home.myInpatients());
        result.put("attention",         home.attention());
        result.put("counts",            home.counts());
        if (perm.has("BILLING_VIEW")) {
            LocalDate month = today.withDayOfMonth(1), before = month.minusMonths(1);
            result.put("revenue",          billing.collected(month, today));   // money received this month
            result.put("revenueLastMonth", billing.collected(before, month.minusDays(1)));
            result.put("revenueByThisDay", billing.collected(before, before.withDayOfMonth(Math.min(today.getDayOfMonth(), before.lengthOfMonth()))));
        }
        return result;
    }

    /** How many of the day's clinic visits are done, under way, waiting and still to come. */
    private static Map<String, Long> visits(List<Appointment> list) {
        Map<Appointment.Status, Long> by = list.stream().collect(Collectors.groupingBy(Appointment::getStatus, Collectors.counting()));
        return Map.of("all", (long) list.size(), "done", by.getOrDefault(Appointment.Status.COMPLETED, 0L), "running", by.getOrDefault(Appointment.Status.IN_PROGRESS, 0L),
                "waiting", by.getOrDefault(Appointment.Status.CHECKED_IN, 0L), "toCome", by.getOrDefault(Appointment.Status.BOOKED, 0L));
    }

    /** Minutes from arrival to the doctor, or null when nobody has been seen today. */
    private static Long averageWait(List<Consultation> consultations) {
        OptionalDouble minutes = consultations.stream().filter(c -> c.getAppointment() != null && c.getAppointment().getArrivalTime() != null)
                .mapToLong(c -> Duration.between(c.getAppointment().getArrivalTime(), c.getConsultedAt().toLocalTime()).toMinutes()).filter(m -> m >= 0).average();
        return minutes.isPresent() ? Math.round(minutes.getAsDouble()) : null;
    }

    /** Patients each department looks after today: in its beds and in its OPD. */
    private static List<Map<String, Object>> departments(List<Admission> inHouse, List<Appointment> came) {
        Map<String, long[]> load = new TreeMap<>();
        inHouse.forEach(a -> count(load, a.getDepartment() != null ? a.getDepartment() : a.getDoctor() != null ? a.getDoctor().getDepartment() : null, 0));
        came.forEach(a -> count(load, a.getDepartment() != null ? a.getDepartment() : a.getDoctor().getDepartment(), 1));
        return load.entrySet().stream().map(e -> Map.<String, Object>of("name", e.getKey(), "admitted", e.getValue()[0], "opd", e.getValue()[1]))
                .sorted(Comparator.comparing((Map<String, Object> m) -> -(long) m.get("admitted") - (long) m.get("opd"))).toList();
    }

    private static void count(Map<String, long[]> load, Department d, int where) {
        load.computeIfAbsent(d != null ? d.getName() : "No department", k -> new long[2])[where]++;
    }

    @GetMapping("/monthly-trend")
    public List<Map<String, Object>> monthlyTrend() {
        LocalDate today = LocalDate.now();
        List<Map<String, Object>> result = new ArrayList<>();
        for (int i = 5; i >= 0; i--) {
            LocalDate month = today.minusMonths(i);
            LocalDate start = month.withDayOfMonth(1);
            LocalDate end   = start.plusMonths(1);

            List<Appointment> visits = appointmentRepo.findByDateBetween(start, end.minusDays(1));
            List<Admission> stays = admissionRepo.findByAdmissionDateBetweenOrderById(start.atStartOfDay(), end.atStartOfDay()).stream().filter(a -> a.getStatus() != Admission.Status.PENDING).toList();
            long emergencies = visits.stream().filter(a -> "EMERGENCY".equalsIgnoreCase(a.getPriority()) || "EMERGENCY".equalsIgnoreCase(a.getVisitType())).count()
                    + stays.stream().filter(a -> "EMERGENCY".equalsIgnoreCase(a.getAdmissionType())).count();

            Map<String, Object> row = new LinkedHashMap<>();
            row.put("month", month.getMonth().getDisplayName(java.time.format.TextStyle.SHORT, java.util.Locale.ENGLISH));
            row.put("opd",   visits.size());
            row.put("ipd",   stays.size());
            row.put("emer",  emergencies);
            result.add(row);
        }
        return result;
    }
}
