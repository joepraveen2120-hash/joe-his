package com.joe.his.repository;

import com.joe.his.entity.adt.Admission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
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
    List<Admission> findByDischargeDateBetween(LocalDateTime from, LocalDateTime to);

    @Query("SELECT a FROM Admission a WHERE a.status IN ('ADMITTED','TRANSFERRED') ORDER BY a.admissionDate DESC")
    List<Admission> findInHouse();
}
