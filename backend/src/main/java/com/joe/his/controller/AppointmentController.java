package com.joe.his.controller;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.DepartmentRepository;
import com.joe.his.repository.PatientRepository;
import com.joe.his.service.Bookings;
import com.joe.his.service.CheckInService;
import com.joe.his.service.RecordNumbers;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/appointments")
@RequiredArgsConstructor
@PreAuthorize("@perm.seesAppointments()")
public class AppointmentController {

    /** Whoever calls patients for a follow-up also books the visit, see FollowUpController. */
    private static final String FOLLOW_UP = "@perm.has('APPOINTMENTS_CREATE', 'APPOINTMENTS_EDIT', 'DISCHARGE_CREATE', 'DISCHARGE_EDIT', 'NURSING_EDIT')";

    private final AppointmentRepository  appointmentRepo;
    private final PatientRepository      patientRepo;
    private final DoctorRepository       doctorRepo;
    private final DepartmentRepository   deptRepo;
    private final Bookings bookings;
    private final CheckInService checkIns;

    @GetMapping
    public List<Appointment> getByDate(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (date != null) return appointmentRepo.findByAppointmentDateOrderById(date);
        if (from != null && to != null) return appointmentRepo.findByDateBetween(from, to);
        if (from != null) return appointmentRepo.findByDateBetween(from, LocalDate.now());
        if (to != null) return appointmentRepo.findByDateBetween(LocalDate.of(2000,1,1), to);
        return appointmentRepo.findAllOrderByDateDesc();
    }

    // Search by appointment number
    @GetMapping("/number/{apptNumber}")
    public ResponseEntity<Appointment> getByNumber(@PathVariable String apptNumber) {
        return appointmentRepo.findByAppointmentNumber(apptNumber)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    // Search today's appointments by patient MRN
    @GetMapping("/today/mrn/{mrn}")
    public ResponseEntity<?> getTodayByMrn(@PathVariable String mrn) {
        var patient = patientRepo.findByMrn(mrn);
        if (patient.isEmpty()) return ResponseEntity.notFound().build();
        List<Appointment> list = appointmentRepo.findByPatientIdAndDate(
                patient.get().getId(), LocalDate.now());
        return ResponseEntity.ok(list);
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("@perm.seesAppointments() or @perm.has('EMR_VIEW', 'DISCHARGE_VIEW')")
    public List<Appointment> getByPatient(@PathVariable Long patientId) {
        return appointmentRepo.findByPatientIdOrderById(patientId);
    }

    @GetMapping("/doctor/{doctorId}")
    public List<Appointment> getByDoctor(@PathVariable Long doctorId) {
        return appointmentRepo.findByDoctorIdOrderByDateTimeDesc(doctorId);
    }

    @PostMapping
    @PreAuthorize(FOLLOW_UP)
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        Appointment appt = new Appointment();

        String mrn = (String) body.get("patientMrn");
        if (mrn != null) {
            var patient = patientRepo.findByMrn(mrn);
            if (patient.isEmpty())
                return ResponseEntity.badRequest().body("Patient not found: " + mrn);
            appt.setPatient(patient.get());
        }

        if (body.get("doctor") instanceof Map<?,?> doc && doc.get("id") != null)
            doctorRepo.findById(Long.valueOf(doc.get("id").toString())).ifPresent(appt::setDoctor);

        if (body.get("department") instanceof Map<?,?> dept && dept.get("id") != null)
            deptRepo.findById(Long.valueOf(dept.get("id").toString())).ifPresent(appt::setDepartment);

        if (body.get("appointmentDate") != null) appt.setAppointmentDate(LocalDate.parse((String) body.get("appointmentDate")));
        if (body.get("appointmentTime") != null) appt.setAppointmentTime(LocalTime.parse((String) body.get("appointmentTime")));
        appt.setVisitType((String) body.getOrDefault("visitType", "OPD"));
        appt.setPriority((String) body.getOrDefault("priority", "NORMAL"));
        appt.setReasonForVisit((String) body.get("reasonForVisit"));
        appt.setRemarks((String) body.get("remarks"));

        return ResponseEntity.ok(bookings.book(RecordNumbers.Kind.APPOINTMENT, LocalDate.now(), appt));
    }

    // Dedicated check-in endpoint — sets arrival time + token number
    @PostMapping("/{id}/checkin")
    @PreAuthorize("@perm.has('CHECKIN_CREATE', 'CHECKIN_EDIT')")
    public ResponseEntity<Appointment> checkIn(@PathVariable Long id) {
        return ResponseEntity.of(checkIns.checkIn(id));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("@perm.has('APPOINTMENTS_EDIT', 'CHECKIN_EDIT', 'OPD_CREATE', 'OPD_EDIT')")
    public ResponseEntity<Appointment> updateStatus(@PathVariable Long id,
                                                     @RequestParam Appointment.Status status) {
        if (status == Appointment.Status.CHECKED_IN) checkIns.checkIn(id); // a booked patient gets the token this way too
        return appointmentRepo.findById(id).map(a -> {
            a.setStatus(status);
            if (status == Appointment.Status.CHECKED_IN && a.getArrivalTime() == null)
                a.setArrivalTime(LocalTime.now().truncatedTo(java.time.temporal.ChronoUnit.SECONDS));
            return ResponseEntity.ok(appointmentRepo.save(a));
        }).orElse(ResponseEntity.notFound().build());
    }
}
