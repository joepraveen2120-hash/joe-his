package com.joe.his.repository.ipd;

import com.joe.his.entity.ipd.MedicationAdministration;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface MedicationAdministrationRepository extends JpaRepository<MedicationAdministration, Long> {
    List<MedicationAdministration> findByAdmissionIdOrderById(Long admissionId);
    List<MedicationAdministration> findByAdmissionIdAndStatusOrderById(Long admissionId, String status);
    List<MedicationAdministration> findByStatusAndScheduledTimeBeforeOrderById(String status, LocalDateTime time);
}
