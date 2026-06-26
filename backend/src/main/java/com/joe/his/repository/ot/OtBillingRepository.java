package com.joe.his.repository.ot;

import com.joe.his.entity.ot.OtBilling;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface OtBillingRepository extends JpaRepository<OtBilling, Long> {
    List<OtBilling> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtBilling> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
