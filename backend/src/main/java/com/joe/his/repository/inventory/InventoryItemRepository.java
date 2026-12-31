package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.InventoryItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;

public interface InventoryItemRepository extends JpaRepository<InventoryItem, Long> {
    List<InventoryItem> findByStatusOrderById(String status);
    boolean existsByItemCode(String itemCode);

    @Query("SELECT i FROM InventoryItem i WHERE i.status = 'ACTIVE' AND i.currentStock <= i.reorderLevel ORDER BY i.id")
    List<InventoryItem> findReorderItems();

    @Query("SELECT i FROM InventoryItem i WHERE LOWER(i.itemName) LIKE LOWER(CONCAT('%',:q,'%')) OR LOWER(i.genericName) LIKE LOWER(CONCAT('%',:q,'%')) ORDER BY i.id")
    List<InventoryItem> search(@Param("q") String query);

    java.util.Optional<InventoryItem> findByItemCode(String itemCode);
}
