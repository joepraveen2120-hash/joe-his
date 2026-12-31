package com.joe.his.repository.insurance;

import com.joe.his.entity.insurance.InsurancePreAuth;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface InsurancePreAuthRepository extends JpaRepository<InsurancePreAuth, Long> {
    List<InsurancePreAuth> findByInsuranceCaseIdOrderByIdAsc(Long caseId);
    List<InsurancePreAuth> findByStatusInOrderById(Collection<String> statuses);
}
