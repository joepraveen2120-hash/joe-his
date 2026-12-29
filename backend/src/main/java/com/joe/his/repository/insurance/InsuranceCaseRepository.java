package com.joe.his.repository.insurance;

import com.joe.his.entity.insurance.InsuranceCase;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface InsuranceCaseRepository extends JpaRepository<InsuranceCase, Long> {
    List<InsuranceCase> findAllByOrderByIdDesc();

    /** The case in force for an admission; a cancelled one no longer counts. */
    @Query("SELECT c FROM InsuranceCase c WHERE c.admission.id = :admissionId AND c.status <> 'CANCELLED' ORDER BY c.id DESC")
    List<InsuranceCase> findLiveByAdmission(@Param("admissionId") Long admissionId);
}
