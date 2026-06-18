package com.joe.his.repository;

import com.joe.his.entity.master.InsurancePlan;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface InsurancePlanRepository extends JpaRepository<InsurancePlan, Long> {
    List<InsurancePlan> findByStatus(String status);
    List<InsurancePlan> findByPayerId(Long payerId);
    boolean existsByPlanCode(String planCode);
}
