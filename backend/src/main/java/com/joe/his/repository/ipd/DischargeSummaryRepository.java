package com.joe.his.repository.ipd;

import com.joe.his.entity.ipd.DischargeSummary;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface DischargeSummaryRepository extends JpaRepository<DischargeSummary, Long> {
    Optional<DischargeSummary> findByAdmissionId(Long admissionId);
}
