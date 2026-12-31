package com.joe.his.service;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.master.DoctorSchedule;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.DoctorScheduleRepository;
import com.joe.his.util.ApiException;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.TextStyle;
import java.util.*;
import java.util.function.Predicate;

/** When a doctor sees outpatients: the clinics of the week, the times of a day that can be booked, and whether a time still has room. */
@Service
@RequiredArgsConstructor
public class DoctorHours {

    /** Monday first, as in {@link DayOfWeek}. */
    private static final List<String> DAYS = List.of("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN");
    /** What a visit takes at a time without a clinic. */
    private static final int USUAL_MINUTES = 30;
    private static final int SHORTEST = 5, LONGEST = 240, MOST_PATIENTS = 20;

    private final DoctorScheduleRepository schedules;
    private final DoctorRepository doctors;
    private final AppointmentRepository visits;
    private final Locks locks;

    /** One clinic in the week of a doctor. */
    public record Clinic(Long doctorId, String dayOfWeek, LocalTime startTime, LocalTime endTime, Integer slotDurationMinutes, Integer maxPatients) {

        static Clinic of(DoctorSchedule s) {
            return new Clinic(s.getDoctor().getId(), s.getDayOfWeek(), s.getStartTime(), s.getEndTime(), s.getSlotDurationMinutes(), s.getMaxPatients());
        }

        /** Never less than the shortest visit, so that an old entry without a length cannot fill a day with endless times. */
        int length() { return Math.max(SHORTEST, slotDurationMinutes == null ? 0 : slotDurationMinutes); }

        int places() { return Math.max(1, maxPatients == null ? 1 : maxPatients); }

        boolean holds(LocalTime time) { return !time.isBefore(startTime) && time.isBefore(endTime); }

        private String text() { return startTime + "–" + endTime; }
    }

    /** One time of a day; bookedCount also counts a visit that only runs into it. */
    public record Slot(String time, String endTime, boolean available, long bookedCount, int maxPatients) {}

    // ── Reading ──

    /** The clinics of every doctor, for the overview of the week. */
    public List<Clinic> all() { return sorted(schedules.findByStatusOrderById("ACTIVE")); }

    public List<Clinic> of(Long doctorId) { return sorted(schedules.findByDoctorIdAndStatusOrderById(doctorId, "ACTIVE")); }

    /** The times of this day, free and taken. */
    public List<Slot> times(Long doctorId, LocalDate date) {
        List<Integer> taken = taken(doctorId, date);
        List<Slot> slots = new ArrayList<>();
        for (Clinic c : on(date, of(doctorId))) {
            for (int start = minute(c.startTime()); start + c.length() <= minute(c.endTime()); start += c.length()) {
                long booked = near(taken, start, c.length());
                slots.add(new Slot(time(start), time(start + c.length()), booked < c.places(), booked, c.places()));
            }
        }
        return slots;
    }

    /** Refuses a time at which the doctor has no room for one more visit. */
    public void needsRoom(Long doctorId, LocalDate date, LocalTime time) {
        List<Clinic> day = on(date, of(doctorId));
        Optional<Clinic> clinic = day.stream().filter(c -> c.holds(time)).findFirst();
        int length = clinic.or(() -> day.stream().findFirst()).map(Clinic::length).orElse(USUAL_MINUTES);
        if (near(taken(doctorId, date), minute(time), length) >= clinic.map(Clinic::places).orElse(1))
            throw ApiException.badRequest("This time slot overlaps an existing appointment for the selected doctor.");
    }

    private List<Integer> taken(Long doctorId, LocalDate date) {
        return visits.findByDoctorIdAndAppointmentDateOrderById(doctorId, date).stream()
                .filter(v -> v.getStatus() != Appointment.Status.CANCELLED && v.getStatus() != Appointment.Status.NO_SHOW)
                .map(v -> minute(v.getAppointmentTime())).toList();
    }

    /** How many visits run into one that starts at this minute; every visit is taken as equally long. */
    private static long near(List<Integer> taken, int start, int length) { return taken.stream().filter(t -> Math.abs(t - start) < length).count(); }

    // ── Changing ──

    /**
     * Puts these clinics in the place of the doctor's present week.
     *
     * @return booked visits still to come that would no longer be in a clinic. When there are any, the week is only saved if sure is set. They stay booked in any case.
     */
    @Transactional
    public List<Appointment> save(Long doctorId, List<Clinic> week, boolean sure) {
        Doctor doctor = doctors.findById(doctorId).orElseThrow(() -> ApiException.notFound("Doctor"));
        check(week);
        locks.doctor(doctorId);
        List<DoctorSchedule> before = schedules.findByDoctorIdAndStatusOrderById(doctorId, "ACTIVE");
        LocalDateTime now = HisClock.now();
        Predicate<Appointment> insideBefore = inside(before.stream().map(Clinic::of).toList()), inside = inside(week), toCome = v -> v.getAppointmentDate().atTime(v.getAppointmentTime()).isAfter(now);
        List<Appointment> outside = visits.findByDoctorIdAndStatusAndAppointmentDateGreaterThanEqualOrderByAppointmentDateAscAppointmentTimeAscIdAsc(doctorId, Appointment.Status.BOOKED, now.toLocalDate())
                .stream().filter(toCome.and(insideBefore).and(inside.negate())).toList();
        if (!outside.isEmpty() && !sure) return outside;
        schedules.deleteAll(before);
        schedules.saveAll(week.stream().map(c -> DoctorSchedule.builder().doctor(doctor).dayOfWeek(c.dayOfWeek()).startTime(c.startTime()).endTime(c.endTime())
                .slotDurationMinutes(c.slotDurationMinutes()).maxPatients(c.maxPatients()).status("ACTIVE").build()).toList());
        return List.of();
    }

    private static Predicate<Appointment> inside(List<Clinic> week) {
        return visit -> on(visit.getAppointmentDate(), week).stream().anyMatch(c -> c.holds(visit.getAppointmentTime()));
    }

    /** Tells what is wrong with a week, and on which day. */
    static void check(List<Clinic> week) {
        if (week == null) throw ApiException.badRequest("The hours are missing");
        for (Clinic c : week) {
            if (c.dayOfWeek() == null || !DAYS.contains(c.dayOfWeek())) throw ApiException.badRequest("Choose a day of the week");
            String day = name(c.dayOfWeek());
            if (c.startTime() == null || c.endTime() == null) throw ApiException.badRequest(day + ": enter when the clinic starts and when it ends");
            if (!c.endTime().isAfter(c.startTime())) throw ApiException.badRequest(day + ": the clinic must end after it starts");
            if (c.slotDurationMinutes() == null || c.slotDurationMinutes() < SHORTEST || c.slotDurationMinutes() > LONGEST)
                throw ApiException.badRequest(day + ": a visit takes " + SHORTEST + " to " + LONGEST + " minutes");
            if (c.maxPatients() == null || c.maxPatients() < 1 || c.maxPatients() > MOST_PATIENTS)
                throw ApiException.badRequest(day + ": 1 to " + MOST_PATIENTS + " patients can come at the same time");
            if (minute(c.endTime()) - minute(c.startTime()) < c.slotDurationMinutes()) throw ApiException.badRequest(day + ": the clinic is shorter than one visit");
        }
        List<Clinic> all = sorted(week);
        for (int i = 1; i < all.size(); i++) {
            Clinic one = all.get(i - 1), next = all.get(i);
            if (one.dayOfWeek().equals(next.dayOfWeek()) && next.startTime().isBefore(one.endTime()))
                throw ApiException.badRequest(name(one.dayOfWeek()) + ": " + one.text() + " and " + next.text() + " overlap");
        }
    }

    // ── Days and minutes ──

    private static List<Clinic> on(LocalDate date, List<Clinic> week) {
        String day = DAYS.get(date.getDayOfWeek().getValue() - 1);
        return week.stream().filter(c -> day.equals(c.dayOfWeek())).toList();
    }

    private static List<Clinic> sorted(List<Clinic> week) {
        return week.stream().sorted(Comparator.comparing((Clinic c) -> DAYS.indexOf(c.dayOfWeek())).thenComparing(Clinic::startTime)).toList();
    }

    private static List<Clinic> sorted(Collection<DoctorSchedule> rows) { return sorted(rows.stream().map(Clinic::of).toList()); }

    private static String name(String day) { return DayOfWeek.of(DAYS.indexOf(day) + 1).getDisplayName(TextStyle.FULL, Locale.ENGLISH); }

    private static int minute(LocalTime time) { return time.getHour() * 60 + time.getMinute(); }

    private static String time(int minute) { return String.format("%02d:%02d", minute / 60, minute % 60); }
}
