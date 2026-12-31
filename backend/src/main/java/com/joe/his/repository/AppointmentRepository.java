package com.joe.his.repository;

import com.joe.his.entity.appointment.Appointment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface AppointmentRepository extends JpaRepository<Appointment, Long> {

    Optional<Appointment> findByAppointmentNumber(String appointmentNumber);
    List<Appointment> findByAppointmentDateOrderById(LocalDate date);
    List<Appointment> findByPatientIdOrderById(Long patientId);
    List<Appointment> findByDoctorIdAndAppointmentDateOrderById(Long doctorId, LocalDate date);
    List<Appointment> findByDoctorIdAndStatusAndAppointmentDateGreaterThanEqualOrderByAppointmentDateAscAppointmentTimeAscIdAsc(Long doctorId, Appointment.Status status, LocalDate from);

    @Query("SELECT a FROM Appointment a WHERE a.patient.id = :patientId AND a.appointmentDate = :date ORDER BY a.id")
    List<Appointment> findByPatientIdAndDate(@Param("patientId") Long patientId, @Param("date") LocalDate date);

    // The highest token given out for that day, 0 when there is none yet
    @Query(value = "SELECT COALESCE(MAX(CAST(substring(token_number FROM '^[0-9]{1,6}$') AS integer)), 0) FROM appointments WHERE appointment_date = :date", nativeQuery = true)
    int highestToken(@Param("date") LocalDate date);

    @Query("SELECT a FROM Appointment a WHERE a.doctor.id = :doctorId ORDER BY a.appointmentDate DESC, a.appointmentTime ASC, a.id")
    List<Appointment> findByDoctorIdOrderByDateTimeDesc(@Param("doctorId") Long doctorId);

    @Query("SELECT a FROM Appointment a WHERE a.appointmentDate BETWEEN :from AND :to ORDER BY a.appointmentDate DESC, a.appointmentTime ASC, a.id")
    List<Appointment> findByDateBetween(@Param("from") LocalDate from, @Param("to") LocalDate to);

    @Query("SELECT a FROM Appointment a ORDER BY a.appointmentDate DESC, a.appointmentTime ASC, a.id")
    List<Appointment> findAllOrderByDateDesc();

    // Exact-time check (legacy, kept for reference)
    @Query("SELECT COUNT(a) > 0 FROM Appointment a WHERE a.doctor.id = :doctorId AND a.appointmentDate = :date AND a.appointmentTime = :time AND a.status NOT IN ('CANCELLED', 'NO_SHOW')")
    boolean existsByDoctorDateTimeNotCancelled(@Param("doctorId") Long doctorId, @Param("date") LocalDate date, @Param("time") java.time.LocalTime time);
}
