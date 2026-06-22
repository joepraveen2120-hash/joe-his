package com.joe.his.repository;

import com.joe.his.entity.radiology.RadiologyOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface RadiologyOrderRepository extends JpaRepository<RadiologyOrder, Long> {
    List<RadiologyOrder> findAllByOrderByIdDesc();
    List<RadiologyOrder> findByPatientIdOrderByIdDesc(Long patientId);
    List<RadiologyOrder> findByStatusOrderByIdDesc(RadiologyOrder.Status status);
    Optional<RadiologyOrder> findByOrderNumber(String orderNumber);

    @Query("SELECT o FROM RadiologyOrder o WHERE o.createdDate BETWEEN :from AND :to ORDER BY o.id DESC")
    List<RadiologyOrder> findByCreatedDateBetween(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);
}
