package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.InventoryCategory;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface InventoryCategoryRepository extends JpaRepository<InventoryCategory, Long> {
    List<InventoryCategory> findByStatusOrderById(String status);
    boolean existsByCategoryCode(String categoryCode);
}
