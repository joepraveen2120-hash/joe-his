package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.StockIssue;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface StockIssueRepository extends JpaRepository<StockIssue, Long> {
    List<StockIssue> findAllByOrderByIssueDateDescIdDesc();
    List<StockIssue> findByDepartmentOrderByIssueDateDescIdDesc(String department);
}
