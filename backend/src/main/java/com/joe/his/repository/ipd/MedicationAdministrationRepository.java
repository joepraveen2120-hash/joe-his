package com.joe.his.repository.ipd;

import com.joe.his.entity.ipd.MedicationAdministration;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MedicationAdministrationRepository extends JpaRepository<MedicationAdministration, Long> {
    List<MedicationAdministration> findByAdmissionId(Long admissionId);
    List<MedicationAdministration> findByAdmissionIdAndStatus(Long admissionId, String status);
}
