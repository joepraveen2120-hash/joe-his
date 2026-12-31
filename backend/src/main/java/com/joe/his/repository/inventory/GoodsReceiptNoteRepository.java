package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.GoodsReceiptNote;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface GoodsReceiptNoteRepository extends JpaRepository<GoodsReceiptNote, Long> {
    List<GoodsReceiptNote> findAllByOrderByReceivedDateDescIdDesc();

    /** Whether goods of this batch were received before. The number is typed by hand: capital letters and outer spaces make no difference. */
    @Query("SELECT COUNT(g) > 0 FROM GoodsReceiptNote g WHERE g.item.id = :itemId AND UPPER(TRIM(g.batchNumber)) = UPPER(TRIM(:batchNumber)) AND g.acceptedQuantity > 0")
    boolean received(Long itemId, String batchNumber);

    /** Accepted goods whose batch is not on the list of batches, the oldest first. Without a batch number the number of the receipt stands for it. */
    @Query("""
            SELECT g FROM GoodsReceiptNote g WHERE g.item IS NOT NULL AND g.acceptedQuantity > 0 AND (TRIM(g.batchNumber) <> '' OR g.expiryDate IS NOT NULL)
              AND NOT EXISTS (SELECT 1 FROM StockBatch b WHERE b.item = g.item AND UPPER(TRIM(b.batchNumber)) = UPPER(COALESCE(NULLIF(TRIM(g.batchNumber), ''), g.grnNumber)))
            ORDER BY g.id""")
    List<GoodsReceiptNote> findNotOnTheList();

    /** How much of a purchase order has come so far. */
    @Query("SELECT COALESCE(SUM(g.acceptedQuantity), 0) FROM GoodsReceiptNote g WHERE g.purchaseOrder.id = :orderId")
    long acceptedFor(Long orderId);
}
