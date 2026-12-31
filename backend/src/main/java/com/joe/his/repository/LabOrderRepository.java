package com.joe.his.repository;

import com.joe.his.entity.lab.LabOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface LabOrderRepository extends JpaRepository<LabOrder, Long> {
    List<LabOrder> findAllByOrderByIdDesc();
    List<LabOrder> findByPatientIdOrderByIdDesc(Long patientId);
    List<LabOrder> findByPatientIdInOrderByIdDesc(Collection<Long> patientIds);
    List<LabOrder> findByStatusOrderByIdDesc(LabOrder.Status status);
    Optional<LabOrder> findByOrderNumber(String orderNumber);
    boolean existsByTestName(String testName);
    long countByReleasedAtGreaterThanEqual(LocalDateTime from);

    @Query("SELECT o FROM LabOrder o WHERE o.isCritical = true AND o.criticalAcknowledgedAt IS NULL ORDER BY o.id DESC")
    List<LabOrder> findUnacknowledgedCritical();

    List<LabOrder> findByStatusInOrderByIdDesc(Collection<LabOrder.Status> statuses);

    /** What the laboratory still has to do something for: not released, or released with a critical result nobody was told about. Scans sent here by mistake are left out. */
    String OPEN = "FROM LabOrder o WHERE (o.status <> 'RELEASED' OR (o.isCritical = true AND o.criticalAcknowledgedAt IS NULL)) AND (o.testCategory IS NULL OR o.testCategory <> 'Radiology')";
    @Query("SELECT o " + OPEN + " ORDER BY o.id DESC")
    List<LabOrder> findOpen();
    @Query("SELECT COUNT(o) " + OPEN)
    long countOpen();

    @Query("SELECT o FROM LabOrder o WHERE o.createdDate BETWEEN :from AND :to ORDER BY o.id DESC")
    List<LabOrder> findByOrderedAtBetween(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);
}
