package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.PurchaseRequisition;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PurchaseRequisitionRepository extends JpaRepository<PurchaseRequisition, Long> {
    List<PurchaseRequisition> findByStatusOrderByRequestDateDescIdDesc(String status);
    List<PurchaseRequisition> findAllByOrderByRequestDateDescIdDesc();
}
