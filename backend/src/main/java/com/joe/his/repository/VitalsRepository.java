package com.joe.his.repository;

import com.joe.his.entity.clinical.Vitals;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface VitalsRepository extends JpaRepository<Vitals, Long> {

    List<Vitals> findByPatientIdOrderByRecordedAtDesc(Long patientId);
    List<Vitals> findByAppointmentIdOrderByRecordedAtDesc(Long appointmentId);
    Optional<Vitals> findTopByAppointmentIdOrderByRecordedAtDesc(Long appointmentId);
}
