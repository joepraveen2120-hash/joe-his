package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.StockReturn;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface StockReturnRepository extends JpaRepository<StockReturn, Long> {
    List<StockReturn> findAllByOrderByReturnDateDescIdDesc();
}
