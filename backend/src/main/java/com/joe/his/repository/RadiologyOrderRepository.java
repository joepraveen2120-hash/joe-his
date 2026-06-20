package com.joe.his.repository;

import com.joe.his.entity.radiology.RadiologyOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface RadiologyOrderRepository extends JpaRepository<RadiologyOrder, Long> {
    List<RadiologyOrder> findAllByOrderByIdDesc();
    List<RadiologyOrder> findByPatientIdOrderByIdDesc(Long patientId);
    List<RadiologyOrder> findByStatusOrderByIdDesc(RadiologyOrder.Status status);
    Optional<RadiologyOrder> findByOrderNumber(String orderNumber);
}
