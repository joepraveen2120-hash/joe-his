package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.StockTransfer;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface StockTransferRepository extends JpaRepository<StockTransfer, Long> {
    List<StockTransfer> findAllByOrderByTransferDateDescIdDesc();
}
