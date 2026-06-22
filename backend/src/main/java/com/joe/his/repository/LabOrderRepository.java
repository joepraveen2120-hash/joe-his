package com.joe.his.repository;

import com.joe.his.entity.lab.LabOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface LabOrderRepository extends JpaRepository<LabOrder, Long> {
    List<LabOrder> findAllByOrderByIdDesc();
    List<LabOrder> findByPatientIdOrderByIdDesc(Long patientId);
    List<LabOrder> findByStatusOrderByIdDesc(LabOrder.Status status);
    Optional<LabOrder> findByOrderNumber(String orderNumber);

    @Query("SELECT o FROM LabOrder o WHERE o.isCritical = true AND o.criticalAcknowledgedAt IS NULL ORDER BY o.id DESC")
    List<LabOrder> findUnacknowledgedCritical();

    List<LabOrder> findByStatusInOrderByIdDesc(List<LabOrder.Status> statuses);

    @Query("SELECT o FROM LabOrder o WHERE o.createdDate BETWEEN :from AND :to ORDER BY o.id DESC")
    List<LabOrder> findByOrderedAtBetween(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);
}
