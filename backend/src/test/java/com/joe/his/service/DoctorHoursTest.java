package com.joe.his.service;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.appointment.Appointment.Status;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.master.DoctorSchedule;
import com.joe.his.entity.patient.Patient;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.DoctorScheduleRepository;
import com.joe.his.service.DoctorHours.Clinic;
import com.joe.his.service.DoctorHours.Slot;
import com.joe.his.util.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** The clinic hours decide which times can be booked. Changing them must not lose a visit that is already booked. */
class DoctorHoursTest {

    private static final long DOCTOR = 7;
    /** The next Monday, so that a booked visit is still to come. */
    private static final LocalDate MONDAY = LocalDate.now().with(java.time.temporal.TemporalAdjusters.next(java.time.DayOfWeek.MONDAY));

    private final DoctorScheduleRepository schedules = mock(DoctorScheduleRepository.class);
    private final DoctorRepository doctors = mock(DoctorRepository.class);
    private final AppointmentRepository visits = mock(AppointmentRepository.class);
    private final RecordNumbers numbers = mock(RecordNumbers.class);
    private final DoctorHours hours = new DoctorHours(schedules, doctors, visits, mock(Locks.class));
    private final Bookings bookings = new Bookings(visits, hours, numbers, mock(Locks.class));

    private final Doctor doctor = Doctor.builder().id(DOCTOR).build();
    private final List<DoctorSchedule> rows = new ArrayList<>();
    private final List<Appointment> booked = new ArrayList<>();

    @BeforeEach
    void memory() {
        when(doctors.findById(DOCTOR)).thenReturn(Optional.of(doctor));
        when(schedules.findByDoctorIdAndStatusOrderById(DOCTOR, "ACTIVE")).thenAnswer(call -> rows.stream().filter(r -> "ACTIVE".equals(r.getStatus())).toList());
        when(schedules.saveAll(any())).thenAnswer(call -> { Iterable<DoctorSchedule> all = call.getArgument(0); all.forEach(rows::add); return rows; });
        org.mockito.Mockito.doAnswer(call -> { Iterable<DoctorSchedule> all = call.getArgument(0); all.forEach(rows::remove); return null; }).when(schedules).deleteAll(anyIterable());
        when(visits.findByDoctorIdAndAppointmentDateOrderById(eq(DOCTOR), any())).thenAnswer(call -> booked.stream().filter(v -> v.getAppointmentDate().equals(call.getArgument(1))).toList());
        when(visits.findByDoctorIdAndStatusAndAppointmentDateGreaterThanEqualOrderByAppointmentDateAscAppointmentTimeAscIdAsc(eq(DOCTOR), eq(Status.BOOKED), any()))
                .thenAnswer(call -> booked.stream().filter(v -> v.getStatus() == Status.BOOKED && !v.getAppointmentDate().isBefore(call.getArgument(2))).toList());
        when(numbers.save(any(), any(), any(), any(), any())).thenAnswer(call -> { booked.add(call.getArgument(2)); return call.getArgument(2); });
    }

    // ── Times of a day ──

    @Test
    void aDayIsCutIntoVisitsAndTheLastOneMustFit() {
        row("MON", "09:00", "10:10", 20, 1);
        assertEquals(List.of("09:00", "09:20", "09:40"), hours.times(DOCTOR, MONDAY).stream().map(Slot::time).toList());
        assertEquals("10:00", hours.times(DOCTOR, MONDAY).get(2).endTime());
        assertTrue(hours.times(DOCTOR, MONDAY.plusDays(1)).isEmpty());
    }

    @Test
    void aBookedTimeIsNoLongerFree() {
        row("MON", "09:00", "10:00", 15, 1);
        visit(MONDAY, "09:15", Status.BOOKED);
        visit(MONDAY, "09:30", Status.CANCELLED);
        visit(MONDAY, "09:45", Status.NO_SHOW);
        assertEquals(List.of("09:00", "09:30", "09:45"), free());
    }

    @Test
    void aVisitBetweenTwoTimesTakesBoth() {
        row("MON", "09:00", "10:00", 15, 1);
        visit(MONDAY, "09:20", Status.CHECKED_IN);
        assertEquals(List.of("09:00", "09:45"), free());
        assertThrows(ApiException.class, () -> hours.needsRoom(DOCTOR, MONDAY, at("09:30")));
        assertDoesNotThrow(() -> hours.needsRoom(DOCTOR, MONDAY, at("09:35")));
    }

    @Test
    void severalPatientsCanShareATimeUntilItIsFull() {
        row("MON", "09:00", "10:00", 30, 2);
        visit(MONDAY, "09:00", Status.BOOKED);
        assertEquals(List.of("09:00", "09:30"), free());
        assertDoesNotThrow(() -> hours.needsRoom(DOCTOR, MONDAY, at("09:00")));
        visit(MONDAY, "09:00", Status.BOOKED);
        assertEquals(List.of("09:30"), free());
        assertThrows(ApiException.class, () -> hours.needsRoom(DOCTOR, MONDAY, at("09:00")));
    }

    @Test
    void outsideTheClinicOneVisitTakesAsLongAsInItOrHalfAnHour() {
        visit(MONDAY, "18:00", Status.BOOKED);
        assertThrows(ApiException.class, () -> hours.needsRoom(DOCTOR, MONDAY, at("18:20")));
        row("MON", "09:00", "10:00", 15, 3);
        assertDoesNotThrow(() -> hours.needsRoom(DOCTOR, MONDAY, at("18:20")));
        assertThrows(ApiException.class, () -> hours.needsRoom(DOCTOR, MONDAY, at("18:10")));
    }

    @Test
    void lateVisitsAreSeenAcrossTheFullHour() {
        visit(MONDAY, "23:50", Status.BOOKED);
        assertThrows(ApiException.class, () -> hours.needsRoom(DOCTOR, MONDAY, at("23:45")));
    }

    @Test
    void anOldEntryWithoutALengthDoesNotFillTheDayWithoutEnd() {
        row("MON", "09:00", "10:00", 0, 1);
        assertEquals(12, hours.times(DOCTOR, MONDAY).size());
        rows.get(0).setStatus("INACTIVE");
        assertTrue(hours.times(DOCTOR, MONDAY).isEmpty());
    }

    @Test
    void theWeekStartsOnMondayAndEachDayInTheMorning() {
        row("SUN", "09:00", "10:00", 15, 1);
        row("MON", "17:00", "19:00", 15, 1);
        row("MON", "09:00", "12:00", 15, 1);
        assertEquals(List.of("MON09:00", "MON17:00", "SUN09:00"), hours.of(DOCTOR).stream().map(c -> c.dayOfWeek() + c.startTime()).toList());
    }

    // ── Changing the week ──

    @Test
    void aWeekReplacesTheOldOne() {
        row("MON", "09:00", "13:00", 15, 1);
        row("TUE", "09:00", "13:00", 15, 1);
        rows.get(1).setStatus("INACTIVE");
        assertTrue(hours.save(DOCTOR, List.of(clinic("MON", "10:00", "12:00", 20, 2), clinic("MON", "17:00", "19:00", 20, 1)), false).isEmpty());
        assertEquals(List.of("10:00", "17:00"), hours.of(DOCTOR).stream().map(c -> c.startTime().toString()).toList());
        assertEquals(3, rows.size(), "hours that were switched off stay");
        assertTrue(hours.save(DOCTOR, List.of(), false).isEmpty());
        assertTrue(hours.of(DOCTOR).isEmpty());
    }

    @Test
    void bookedVisitsOutsideTheNewHoursAreNamedFirst() {
        row("MON", "09:00", "13:00", 15, 1);
        Appointment late = visit(MONDAY, "12:30", Status.BOOKED);
        visit(MONDAY, "09:30", Status.BOOKED);
        visit(MONDAY, "12:00", Status.CANCELLED);
        visit(MONDAY, "20:00", Status.BOOKED);  // was outside before
        List<Clinic> shorter = List.of(clinic("MON", "09:00", "12:00", 15, 1));
        assertEquals(List.of(late), hours.save(DOCTOR, shorter, false));
        assertEquals("13:00", hours.of(DOCTOR).get(0).endTime().toString(), "nothing is saved before somebody has seen them");
        assertTrue(hours.save(DOCTOR, shorter, true).isEmpty());
        assertEquals("12:00", hours.of(DOCTOR).get(0).endTime().toString());
        assertEquals(Status.BOOKED, late.getStatus());
    }

    @Test
    void wrongHoursAreRefusedWithTheDay() {
        refused("Monday: the clinic must end after it starts", clinic("MON", "13:00", "09:00", 15, 1));
        refused("Monday: the clinic must end after it starts", clinic("MON", "09:00", "09:00", 15, 1));
        refused("Tuesday: enter when the clinic starts and when it ends", new Clinic(null, "TUE", at("09:00"), null, 15, 1));
        refused("Sunday: a visit takes 5 to 240 minutes", clinic("SUN", "09:00", "12:00", 0, 1));
        refused("Sunday: a visit takes 5 to 240 minutes", new Clinic(null, "SUN", at("09:00"), at("12:00"), null, 1));
        refused("Friday: 1 to 20 patients can come at the same time", clinic("FRI", "09:00", "12:00", 15, 0));
        refused("Friday: the clinic is shorter than one visit", clinic("FRI", "09:00", "09:20", 30, 1));
        refused("Choose a day of the week", clinic("XXX", "09:00", "12:00", 15, 1));
        refused("Monday: 09:00–12:00 and 11:00–13:00 overlap", clinic("MON", "11:00", "13:00", 15, 1), clinic("MON", "09:00", "12:00", 15, 1));
        assertDoesNotThrow(() -> DoctorHours.check(List.of(clinic("MON", "09:00", "12:00", 15, 1), clinic("MON", "12:00", "13:00", 15, 1), clinic("TUE", "09:00", "12:00", 15, 1))));
    }

    @Test
    void hoursOfAnUnknownDoctorAreRefused() { assertThrows(ApiException.class, () -> hours.save(99L, List.of(), false)); }

    // ── Booking ──

    @Test
    void oneTimeIsGivenAwayOnce() {
        row("MON", "09:00", "10:00", 15, 1);
        assertEquals(Status.BOOKED, bookings.book(RecordNumbers.Kind.APPOINTMENT, LocalDate.now(), wish(MONDAY, "09:15")).getStatus());
        ApiException no = assertThrows(ApiException.class, () -> bookings.book(RecordNumbers.Kind.CHAT_APPOINTMENT, MONDAY, wish(MONDAY, "09:15")));
        assertTrue(no.getMessage().contains("overlaps"));
        assertEquals(1, booked.size());
    }

    @Test
    void aBookingNeedsAPatientADoctorAndATimeToCome() {
        assertEquals("Cannot book an appointment in the past.", why(wish(LocalDate.now().minusDays(1), "09:15")));
        Appointment nobody = wish(MONDAY, "09:15");
        nobody.setPatient(null);
        assertEquals("Choose a patient", why(nobody));
        Appointment dead = wish(MONDAY, "09:15");
        dead.getPatient().setStatus("DECEASED");
        assertEquals("This patient is recorded as deceased", why(dead));
        Appointment open = wish(MONDAY, "09:15");
        open.setAppointmentTime(null);
        assertEquals("Choose a day and a time", why(open));
        Appointment noDoctor = wish(MONDAY, "09:15");
        noDoctor.setDoctor(null);
        assertEquals("Choose a doctor", why(noDoctor));
        assertTrue(booked.isEmpty());
    }

    // ── Helpers ──

    private String why(Appointment visit) { return assertThrows(ApiException.class, () -> bookings.book(RecordNumbers.Kind.APPOINTMENT, LocalDate.now(), visit)).getMessage(); }

    private static void refused(String message, Clinic... week) { assertEquals(message, assertThrows(ApiException.class, () -> DoctorHours.check(List.of(week))).getMessage()); }

    private List<String> free() { return hours.times(DOCTOR, MONDAY).stream().filter(Slot::available).map(Slot::time).toList(); }

    private void row(String day, String from, String to, int minutes, int patients) {
        rows.add(DoctorSchedule.builder().doctor(doctor).dayOfWeek(day).startTime(at(from)).endTime(at(to)).slotDurationMinutes(minutes).maxPatients(patients).status("ACTIVE").build());
    }

    private Appointment wish(LocalDate date, String time) {
        Patient patient = new Patient();
        patient.setStatus("ACTIVE");
        return Appointment.builder().patient(patient).doctor(doctor).appointmentDate(date).appointmentTime(at(time)).build();
    }

    private Appointment visit(LocalDate date, String time, Status status) {
        Appointment visit = wish(date, time);
        visit.setStatus(status);
        booked.add(visit);
        return visit;
    }

    private static Clinic clinic(String day, String from, String to, int minutes, int patients) { return new Clinic(null, day, at(from), at(to), minutes, patients); }

    private static LocalTime at(String time) { return LocalTime.parse(time); }
}
