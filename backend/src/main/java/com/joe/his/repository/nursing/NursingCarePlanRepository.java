package com.joe.his.repository.nursing;

import com.joe.his.entity.nursing.NursingCarePlan;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface NursingCarePlanRepository extends JpaRepository<NursingCarePlan, Long> {
    List<NursingCarePlan> findByAdmissionIdOrderByCreatedDateTimeDescIdDesc(Long admissionId);
}
