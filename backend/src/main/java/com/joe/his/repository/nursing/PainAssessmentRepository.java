package com.joe.his.repository.nursing;

import com.joe.his.entity.nursing.PainAssessment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PainAssessmentRepository extends JpaRepository<PainAssessment, Long> {
    List<PainAssessment> findByAdmissionIdOrderByAssessmentDateTimeDescIdDesc(Long admissionId);
}
