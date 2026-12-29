package com.joe.his.controller;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.DoctorScheduleRepository;
import com.joe.his.repository.DepartmentRepository;
import com.joe.his.repository.PatientRepository;
import com.joe.his.service.CheckInService;
import com.joe.his.service.RecordNumbers;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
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
    private final DoctorScheduleRepository scheduleRepo;
    private final RecordNumbers numbers;
    private final CheckInService checkIns;

    @GetMapping
    public List<Appointment> getByDate(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        if (date != null) return appointmentRepo.findByAppointmentDate(date);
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
        return appointmentRepo.findByPatientId(patientId);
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
            if ("DECEASED".equals(patient.get().getStatus()))
                return ResponseEntity.badRequest().body(Map.of("message", "This patient is recorded as deceased"));
            appt.setPatient(patient.get());
        }

        Long doctorId = null;
        if (body.get("doctor") instanceof Map<?,?> doc && doc.get("id") != null) {
            doctorId = Long.valueOf(doc.get("id").toString());
            final Long fDoctorId = doctorId;
            doctorRepo.findById(fDoctorId).ifPresent(appt::setDoctor);
        }

        if (body.get("department") instanceof Map<?,?> dept && dept.get("id") != null)
            deptRepo.findById(Long.valueOf(dept.get("id").toString())).ifPresent(appt::setDepartment);

        LocalDate date = null;
        LocalTime time = null;
        if (body.get("appointmentDate") != null)
            date = LocalDate.parse((String) body.get("appointmentDate"));
        if (body.get("appointmentTime") != null)
            time = LocalTime.parse((String) body.get("appointmentTime"));

        // Reject past date/time
        if (date != null && time != null) {
            if (date.isBefore(java.time.LocalDate.now()) ||
               (date.isEqual(java.time.LocalDate.now()) && time.isBefore(java.time.LocalTime.now()))) {
                return ResponseEntity.badRequest()
                        .body(Map.of("message", "Cannot book an appointment in the past."));
            }
        }

        // Overlap check: block any new booking whose window overlaps an existing one
        if (doctorId != null && date != null && time != null) {
            // Look up slot duration from doctor schedule for that day; default 30 min
            String dayAbbr = date.getDayOfWeek()
                    .getDisplayName(TextStyle.SHORT, Locale.ENGLISH).toUpperCase().substring(0, 3);
            int slotMins = scheduleRepo.findByDoctorIdAndDayOfWeek(doctorId, dayAbbr)
                    .stream().mapToInt(s -> s.getSlotDurationMinutes()).findFirst().orElse(30);

            boolean conflict = appointmentRepo.existsOverlap(
                    doctorId, date.toString(), time.toString(), slotMins);
            if (conflict)
                return ResponseEntity.badRequest()
                        .body(Map.of("message", "This time slot overlaps an existing appointment for the selected doctor."));
        }

        appt.setAppointmentDate(date);
        appt.setAppointmentTime(time);
        appt.setVisitType((String) body.getOrDefault("visitType", "OPD"));
        appt.setPriority((String) body.getOrDefault("priority", "NORMAL"));
        appt.setReasonForVisit((String) body.get("reasonForVisit"));
        appt.setRemarks((String) body.get("remarks"));
        appt.setStatus(Appointment.Status.BOOKED);

        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.APPOINTMENT, appt, Appointment::setAppointmentNumber, appointmentRepo));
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
