package com.joe.his.repository.insurance;

import com.joe.his.entity.insurance.InsuranceQuery;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InsuranceQueryRepository extends JpaRepository<InsuranceQuery, Long> {
    List<InsuranceQuery> findByInsuranceCaseIdOrderByIdDesc(Long caseId);
    List<InsuranceQuery> findByStatusOrderById(String status);
}
