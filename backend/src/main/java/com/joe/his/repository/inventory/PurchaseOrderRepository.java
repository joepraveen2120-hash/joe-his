package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.PurchaseOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, Long> {
    List<PurchaseOrder> findByStatusOrderByPoDateDescIdDesc(String status);
    List<PurchaseOrder> findAllByOrderByPoDateDescIdDesc();
}
