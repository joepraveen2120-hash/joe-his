package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.GoodsReceiptNote;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface GoodsReceiptNoteRepository extends JpaRepository<GoodsReceiptNote, Long> {
    List<GoodsReceiptNote> findAllByOrderByReceivedDateDesc();

    /** Whether goods of this batch were received before. The number is typed by hand: capital letters and outer spaces make no difference. */
    @Query("SELECT COUNT(g) > 0 FROM GoodsReceiptNote g WHERE g.item.id = :itemId AND UPPER(TRIM(g.batchNumber)) = UPPER(TRIM(:batchNumber)) AND g.acceptedQuantity > 0")
    boolean received(Long itemId, String batchNumber);
}
