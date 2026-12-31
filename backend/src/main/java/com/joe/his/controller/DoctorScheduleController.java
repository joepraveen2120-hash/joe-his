package com.joe.his.controller;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.DoctorHours;
import com.joe.his.service.DoctorHours.Clinic;
import com.joe.his.service.DoctorHours.Slot;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The hours in which doctors see outpatients. */
@RestController
@RequestMapping("/api/doctor-schedules")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class DoctorScheduleController {

    /** hours: the whole week of the doctor. sure: also when booked visits are then outside the hours. */
    public record Week(List<Clinic> hours, Boolean sure) {}

    private final DoctorHours hours;
    private final PermissionGuard perm;

    @GetMapping
    public List<Clinic> getAll() { return hours.all(); }

    @GetMapping("/doctor/{doctorId}")
    public List<Clinic> getByDoctor(@PathVariable Long doctorId) { return hours.of(doctorId); }

    @PutMapping("/doctor/{doctorId}")
    @PreAuthorize("@perm.has('MASTERS_EDIT')")
    public ResponseEntity<?> save(@PathVariable Long doctorId, @RequestBody Week week) {
        List<Appointment> outside = hours.save(doctorId, week.hours(), Boolean.TRUE.equals(week.sure()));
        if (outside.isEmpty()) return ResponseEntity.ok(hours.of(doctorId));
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("question", "outside", "visits", outside.stream().map(this::brief).toList(),
                "message", outside.size() == 1 ? "1 booked visit is outside these hours." : outside.size() + " booked visits are outside these hours."));
    }

    /** The times of one day that can be booked, e.g. /slots?doctorId=1&date=2025-01-15 */
    @GetMapping("/slots")
    public List<Slot> getSlots(@RequestParam Long doctorId, @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) { return hours.times(doctorId, date); }

    /** Who has to be called. The names only for those who may see appointments. */
    private Map<String, Object> brief(Appointment visit) {
        Map<String, Object> brief = new LinkedHashMap<>();
        brief.put("id", visit.getId());
        brief.put("number", visit.getAppointmentNumber());
        brief.put("date", visit.getAppointmentDate());
        brief.put("time", visit.getAppointmentTime());
        if (perm.seesAppointments()) {
            brief.put("patient", (visit.getPatient().getFirstName() + " " + visit.getPatient().getLastName()).trim());
            brief.put("phone", visit.getPatient().getPhone());
        }
        return brief;
    }
}
