package com.joe.his.repository.discharge;

import com.joe.his.entity.discharge.DischargeCase;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface DischargeCaseRepository extends JpaRepository<DischargeCase, Long> {
    List<DischargeCase> findAllByOrderByIdDesc();
    List<DischargeCase> findByStatusOrderById(String status);
    long countByStatus(String status);

    @Query("SELECT c FROM DischargeCase c WHERE c.admission.id = :admissionId AND c.status <> 'CANCELLED' ORDER BY c.id DESC")
    List<DischargeCase> findLiveByAdmission(@Param("admissionId") Long admissionId);
}
