package com.joe.his.repository.mrd;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.mrd.MedicalRecordFile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface MedicalRecordFileRepository extends JpaRepository<MedicalRecordFile, Long> {
    List<MedicalRecordFile> findAllByOrderByIdDesc();
    Optional<MedicalRecordFile> findByAdmissionId(Long admissionId);

    @Query("SELECT a FROM Admission a WHERE a.status = 'DISCHARGED' AND NOT EXISTS (SELECT f.id FROM MedicalRecordFile f WHERE f.admission = a) ORDER BY a.dischargeDate, a.id")
    List<Admission> findDischargedWithoutFile();
}
