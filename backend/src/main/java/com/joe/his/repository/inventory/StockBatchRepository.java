package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.StockBatch;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDate;
import java.util.List;

public interface StockBatchRepository extends JpaRepository<StockBatch, Long> {
    List<StockBatch> findByItemIdOrderById(Long itemId);

    /** The oldest first. Compares the number like {@link GoodsReceiptNoteRepository#received}. */
    @Query("SELECT b FROM StockBatch b WHERE b.item.id = :itemId AND UPPER(TRIM(b.batchNumber)) = UPPER(TRIM(:batchNumber)) AND b.withoutReceipt > 0 ORDER BY b.id")
    List<StockBatch> findWithoutReceipt(Long itemId, String batchNumber);

    /** Batches with this number that are in the stock, the oldest first. */
    @Query("SELECT b FROM StockBatch b WHERE b.item.id = :itemId AND UPPER(TRIM(b.batchNumber)) = UPPER(TRIM(:batchNumber)) AND b.status = 'ACTIVE' ORDER BY b.id")
    List<StockBatch> findOpen(Long itemId, String batchNumber);

    @Query("SELECT b FROM StockBatch b WHERE b.expiryDate IS NOT NULL AND b.expiryDate <= :threshold AND b.status = 'ACTIVE' ORDER BY b.expiryDate, b.id")
    List<StockBatch> findExpiringBefore(LocalDate threshold);
}
