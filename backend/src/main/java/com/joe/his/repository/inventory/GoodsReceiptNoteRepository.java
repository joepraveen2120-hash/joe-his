package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.GoodsReceiptNote;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface GoodsReceiptNoteRepository extends JpaRepository<GoodsReceiptNote, Long> {
    List<GoodsReceiptNote> findAllByOrderByReceivedDateDesc();
}
