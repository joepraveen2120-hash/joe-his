package com.joe.his.repository.nursing;

import com.joe.his.entity.nursing.PatientIdentityVerification;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PatientIdentityVerificationRepository extends JpaRepository<PatientIdentityVerification, Long> {
    List<PatientIdentityVerification> findByAdmissionIdOrderByVerifiedDateTimeDescIdDesc(Long admissionId);
}
