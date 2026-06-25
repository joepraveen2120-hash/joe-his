package com.joe.his.repository;

import com.joe.his.entity.adt.Admission;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface AdmissionRepository extends JpaRepository<Admission, Long> {
    Optional<Admission> findByAdmissionNumber(String admissionNumber);
    List<Admission> findByPatientId(Long patientId);
    List<Admission> findByStatus(Admission.Status status);
    List<Admission> findByWardIdAndStatus(Long wardId, Admission.Status status);
    List<Admission> findByDoctorId(Long doctorId);
    List<Admission> findByAdmissionDateBetween(LocalDateTime from, LocalDateTime to);
}
