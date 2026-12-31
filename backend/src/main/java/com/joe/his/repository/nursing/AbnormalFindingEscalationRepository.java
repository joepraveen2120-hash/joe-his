package com.joe.his.repository.nursing;

import com.joe.his.entity.nursing.AbnormalFindingEscalation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface AbnormalFindingEscalationRepository extends JpaRepository<AbnormalFindingEscalation, Long> {
    List<AbnormalFindingEscalation> findByAdmissionIdOrderByEscalationDateTimeDescIdDesc(Long admissionId);
}
