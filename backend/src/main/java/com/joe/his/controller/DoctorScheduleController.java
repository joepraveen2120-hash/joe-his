package com.joe.his.controller;

import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.master.DoctorSchedule;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.DoctorScheduleRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.TextStyle;
import java.util.*;

@RestController
@RequestMapping("/api/doctor-schedules")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class DoctorScheduleController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT')";

    private final DoctorScheduleRepository scheduleRepo;
    private final DoctorRepository doctorRepo;
    private final AppointmentRepository appointmentRepo;

    @GetMapping("/doctor/{doctorId}")
    public List<DoctorSchedule> getByDoctor(@PathVariable Long doctorId) {
        return scheduleRepo.findByDoctorId(doctorId);
    }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<?> create(@RequestBody DoctorSchedule schedule) {
        if (schedule.getDoctor() != null && schedule.getDoctor().getId() != null)
            doctorRepo.findById(schedule.getDoctor().getId()).ifPresent(schedule::setDoctor);
        return ResponseEntity.ok(scheduleRepo.save(schedule));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody DoctorSchedule updated) {
        return scheduleRepo.findById(id).map(s -> {
            if (updated.getDoctor() != null && updated.getDoctor().getId() != null)
                doctorRepo.findById(updated.getDoctor().getId()).ifPresent(s::setDoctor);
            s.setDayOfWeek(updated.getDayOfWeek());
            s.setStartTime(updated.getStartTime());
            s.setEndTime(updated.getEndTime());
            s.setSlotDurationMinutes(updated.getSlotDurationMinutes());
            s.setMaxPatients(updated.getMaxPatients());
            s.setStatus(updated.getStatus());
            return ResponseEntity.ok(scheduleRepo.save(s));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@perm.has('MASTERS_DELETE')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        scheduleRepo.deleteById(id);
        return ResponseEntity.ok().build();
    }

    /**
     * GET /api/doctor-schedules/slots?doctorId=1&date=2025-01-15
     * Returns list of time slot strings with booked count
     */
    @GetMapping("/slots")
    public List<Map<String, Object>> getSlots(
            @RequestParam Long doctorId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {

        String dayAbbr = date.getDayOfWeek()
                .getDisplayName(TextStyle.SHORT, Locale.ENGLISH).toUpperCase().substring(0, 3);

        List<DoctorSchedule> schedules = scheduleRepo.findByDoctorIdAndDayOfWeek(doctorId, dayAbbr);

        // Get already-booked times for this doctor/date (not cancelled/no-show)
        List<String> bookedTimes = appointmentRepo
                .findByDoctorIdAndDateAndNotCancelled(doctorId, date);

        List<Map<String, Object>> slots = new ArrayList<>();
        for (DoctorSchedule sch : schedules) {
            LocalTime cursor = sch.getStartTime();
            while (cursor.plusMinutes(sch.getSlotDurationMinutes()).compareTo(sch.getEndTime()) <= 0) {
                String timeStr = cursor.toString();
                LocalTime slotEnd = cursor.plusMinutes(sch.getSlotDurationMinutes());
                long bookedCount = bookedTimes.stream().filter(t -> t.equals(timeStr)).count();
                Map<String, Object> slot = new LinkedHashMap<>();
                slot.put("time", timeStr);
                slot.put("endTime", slotEnd.toString());
                slot.put("display", formatTime(cursor) + " – " + formatTime(slotEnd));
                slot.put("available", bookedCount < sch.getMaxPatients());
                slot.put("bookedCount", bookedCount);
                slot.put("maxPatients", sch.getMaxPatients());
                slots.add(slot);
                cursor = slotEnd;
            }
        }
        return slots;
    }

    private String formatTime(LocalTime t) {
        int h = t.getHour();
        int m = t.getMinute();
        String ampm = h >= 12 ? "PM" : "AM";
        int h12 = h % 12 == 0 ? 12 : h % 12;
        return String.format("%d:%02d %s", h12, m, ampm);
    }
}
