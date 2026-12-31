package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.ConsumptionRecord;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.List;

public interface ConsumptionRecordRepository extends JpaRepository<ConsumptionRecord, Long> {
    List<ConsumptionRecord> findByDepartmentOrderByConsumptionDateDescIdDesc(String department);
    List<ConsumptionRecord> findByConsumptionDateBetweenOrderByConsumptionDateDescIdDesc(LocalDate from, LocalDate to);
    List<ConsumptionRecord> findAllByOrderByConsumptionDateDescIdDesc();
}
