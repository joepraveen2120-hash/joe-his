package com.joe.his.repository;

import com.joe.his.entity.adt.Admission;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface AdmissionRepository extends JpaRepository<Admission, Long> {
    Optional<Admission> findByAdmissionNumber(String admissionNumber);
    List<Admission> findByPatientId(Long patientId);
    List<Admission> findByStatus(Admission.Status status);
}
