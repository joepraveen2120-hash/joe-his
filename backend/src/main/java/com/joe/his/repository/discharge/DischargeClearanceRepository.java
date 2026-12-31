package com.joe.his.repository.discharge;

import com.joe.his.entity.discharge.DischargeClearance;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface DischargeClearanceRepository extends JpaRepository<DischargeClearance, Long> {
    List<DischargeClearance> findByDischargeCaseIdOrderByIdAsc(Long caseId);
    List<DischargeClearance> findByDischargeCaseIdInOrderById(Collection<Long> caseIds);
}
