package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.StockAudit;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface StockAuditRepository extends JpaRepository<StockAudit, Long> {
    List<StockAudit> findAllByOrderByAuditDateDesc();
    List<StockAudit> findByStatus(String status);
}
