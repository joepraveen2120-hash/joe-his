package com.joe.his.service;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.repository.AppointmentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

/** Arrival at the front desk. Check-ins take turns, so no two patients of a day get the same token. */
@Service
@RequiredArgsConstructor
public class CheckInService {

    private final AppointmentRepository appointmentRepo;
    private final Locks locks;

    /** Gives a booked patient the next token of the day. An appointment that is already checked in stays as it is. */
    @Transactional
    public Optional<Appointment> checkIn(Long appointmentId) {
        locks.numbers("tokens");
        return appointmentRepo.findById(appointmentId).map(a -> {
            if (a.getStatus() != Appointment.Status.BOOKED) return a;
            a.setStatus(Appointment.Status.CHECKED_IN);
            a.setArrivalTime(LocalTime.now().truncatedTo(ChronoUnit.SECONDS));
            a.setTokenNumber(String.format("%03d", appointmentRepo.highestToken(a.getAppointmentDate()) + 1));
            return appointmentRepo.save(a);
        });
    }
}
