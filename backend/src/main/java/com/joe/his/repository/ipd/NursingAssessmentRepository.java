package com.joe.his.repository.ipd;

import com.joe.his.entity.ipd.NursingAssessment;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface NursingAssessmentRepository extends JpaRepository<NursingAssessment, Long> {
    List<NursingAssessment> findByAdmissionIdOrderById(Long admissionId);
}
