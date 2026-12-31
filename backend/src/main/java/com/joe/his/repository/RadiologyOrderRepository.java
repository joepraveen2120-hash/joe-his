package com.joe.his.repository;

import com.joe.his.entity.radiology.RadiologyOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface RadiologyOrderRepository extends JpaRepository<RadiologyOrder, Long> {
    List<RadiologyOrder> findAllByOrderByIdDesc();
    List<RadiologyOrder> findByPatientIdOrderByIdDesc(Long patientId);
    List<RadiologyOrder> findByPatientIdInOrderByIdDesc(Collection<Long> patientIds);
    List<RadiologyOrder> findByStatusOrderByIdDesc(RadiologyOrder.Status status);
    List<RadiologyOrder> findByStatusInOrderById(Collection<RadiologyOrder.Status> statuses);
    long countByStatusIn(Collection<RadiologyOrder.Status> statuses);
    /** Critical findings that no doctor was told yet */
    List<RadiologyOrder> findByCriticalFindingNotNullAndCriticalToldAtIsNullOrderById();
    Optional<RadiologyOrder> findByOrderNumber(String orderNumber);

    @Query("SELECT o FROM RadiologyOrder o WHERE o.createdDate BETWEEN :from AND :to ORDER BY o.id DESC")
    List<RadiologyOrder> findByCreatedDateBetween(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("SELECT o FROM RadiologyOrder o WHERE o.patient.id = :pid AND o.modality = :modality AND o.status NOT IN ('DELIVERED') ORDER BY o.id DESC")
    List<RadiologyOrder> findActiveByPatientAndModality(@Param("pid") Long patientId, @Param("modality") String modality);

    Optional<RadiologyOrder> findByStudyInstanceUid(String studyInstanceUid);
    List<RadiologyOrder> findByStudyInstanceUidOrderById(String studyInstanceUid);
    List<RadiologyOrder> findByPatientMrnIgnoreCaseOrderByIdDesc(String mrn);
}
