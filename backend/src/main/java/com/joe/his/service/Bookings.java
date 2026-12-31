package com.joe.his.service;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** The one way to a new appointment, for the booking page, the calls after a discharge and the assistant. */
@Service
@RequiredArgsConstructor
public class Bookings {

    private final AppointmentRepository visits;
    private final DoctorHours hours;
    private final RecordNumbers numbers;
    private final Locks locks;

    /** Two people who book the same doctor take turns, so that one time is not given away twice. */
    @Transactional
    public Appointment book(RecordNumbers.Kind kind, LocalDate dayInNumber, Appointment visit) {
        if (visit.getPatient() == null) throw ApiException.badRequest("Choose a patient");
        if ("DECEASED".equals(visit.getPatient().getStatus())) throw ApiException.badRequest("This patient is recorded as deceased");
        if (visit.getDoctor() == null) throw ApiException.badRequest("Choose a doctor");
        if (visit.getAppointmentDate() == null || visit.getAppointmentTime() == null) throw ApiException.badRequest("Choose a day and a time");
        if (visit.getAppointmentDate().atTime(visit.getAppointmentTime()).isBefore(LocalDateTime.now())) throw ApiException.badRequest("Cannot book an appointment in the past.");
        locks.doctor(visit.getDoctor().getId());
        hours.needsRoom(visit.getDoctor().getId(), visit.getAppointmentDate(), visit.getAppointmentTime());
        visit.setStatus(Appointment.Status.BOOKED);
        return numbers.save(kind, dayInNumber, visit, Appointment::setAppointmentNumber, visits);
    }
}
