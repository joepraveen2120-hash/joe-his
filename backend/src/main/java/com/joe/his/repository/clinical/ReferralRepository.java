package com.joe.his.repository.clinical;

import com.joe.his.entity.clinical.Referral;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReferralRepository extends JpaRepository<Referral, Long> {
    List<Referral> findAllByOrderByIdDesc();
    List<Referral> findByPatientIdOrderByIdDesc(Long patientId);
    List<Referral> findByAdmissionIdOrderByIdDesc(Long admissionId);
}
