package com.joe.his.repository;

import com.joe.his.entity.adt.Admission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface AdmissionRepository extends JpaRepository<Admission, Long> {
    Optional<Admission> findByAdmissionNumber(String admissionNumber);
    List<Admission> findByPatientIdOrderById(Long patientId);
    List<Admission> findByStatusOrderById(Admission.Status status);
    long countByStatus(Admission.Status status);
    List<Admission> findByWardIdAndStatusOrderById(Long wardId, Admission.Status status);
    List<Admission> findByDoctorIdOrderById(Long doctorId);
    List<Admission> findByAdmissionDateBetweenOrderById(LocalDateTime from, LocalDateTime to);
    List<Admission> findByDischargeDateBetweenOrderById(LocalDateTime from, LocalDateTime to);

    @Query("SELECT a FROM Admission a WHERE a.status IN ('ADMITTED','TRANSFERRED') ORDER BY a.admissionDate DESC, a.id DESC")
    List<Admission> findInHouse();
}
