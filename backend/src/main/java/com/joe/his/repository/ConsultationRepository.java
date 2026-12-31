package com.joe.his.repository;

import com.joe.his.entity.clinical.Consultation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface ConsultationRepository extends JpaRepository<Consultation, Long> {

    Optional<Consultation> findByAppointmentId(Long appointmentId);

    List<Consultation> findByPatientIdOrderByConsultedAtDescIdDesc(Long patientId);

    List<Consultation> findByConsultedAtBetweenOrderById(java.time.LocalDateTime from, java.time.LocalDateTime to);

    // All consultations (history) — full list for admin/history view
    @Query("""
        SELECT a FROM com.joe.his.entity.appointment.Appointment a
        WHERE a.status IN ('CHECKED_IN','IN_PROGRESS','COMPLETED')
        ORDER BY a.appointmentDate DESC, a.tokenNumber ASC
        """)
    List<com.joe.his.entity.appointment.Appointment> findAllHistory();

    @Query("""
        SELECT a FROM com.joe.his.entity.appointment.Appointment a
        WHERE a.doctor.id = :doctorId
        AND a.status IN ('CHECKED_IN','IN_PROGRESS','COMPLETED')
        ORDER BY a.appointmentDate DESC, a.tokenNumber ASC
        """)
    List<com.joe.his.entity.appointment.Appointment> findHistoryForDoctor(@Param("doctorId") Long doctorId);

    @Query("""
        SELECT a FROM com.joe.his.entity.appointment.Appointment a
        WHERE a.appointmentDate = :date
        AND a.status IN ('CHECKED_IN','IN_PROGRESS','COMPLETED')
        ORDER BY a.doctor.id ASC, a.tokenNumber ASC
        """)
    List<com.joe.his.entity.appointment.Appointment> findTodayQueueAll(@Param("date") LocalDate date);

    // Today's appointments for a specific doctor
    @Query("""
        SELECT a FROM com.joe.his.entity.appointment.Appointment a
        WHERE a.appointmentDate = :date
        AND a.doctor.id = :doctorId
        AND a.status IN ('CHECKED_IN','IN_PROGRESS','COMPLETED')
        ORDER BY a.tokenNumber ASC
        """)
    List<com.joe.his.entity.appointment.Appointment> findTodayQueueForDoctor(
            @Param("doctorId") Long doctorId, @Param("date") LocalDate date);
}
