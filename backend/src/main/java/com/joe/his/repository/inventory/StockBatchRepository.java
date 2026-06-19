package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.StockBatch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDate;
import java.util.List;

public interface StockBatchRepository extends JpaRepository<StockBatch, Long> {
    List<StockBatch> findByItemId(Long itemId);

    @Query("SELECT b FROM StockBatch b WHERE b.expiryDate IS NOT NULL AND b.expiryDate <= :threshold AND b.status = 'ACTIVE'")
    List<StockBatch> findExpiringBefore(LocalDate threshold);
}
