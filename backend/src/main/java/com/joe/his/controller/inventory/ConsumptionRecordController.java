package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.ConsumptionRecord;
import com.joe.his.repository.inventory.ConsumptionRecordRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/consumption")
@RequiredArgsConstructor
public class ConsumptionRecordController {

    private final ConsumptionRecordRepository repo;
    private final InventoryItemRepository itemRepo;

    @GetMapping
    public List<ConsumptionRecord> getAll() { return repo.findAllByOrderByConsumptionDateDesc(); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        ConsumptionRecord rec = new ConsumptionRecord();
        rec.setConsumptionDate(LocalDate.now());
        rec.setDepartment((String) body.get("department"));
        rec.setPatientReference((String) body.get("patientReference"));
        rec.setConsumptionType((String) body.get("consumptionType"));
        rec.setRemarks((String) body.get("remarks"));
        rec.setQuantityUsed(body.get("quantityUsed") != null ? Integer.valueOf(body.get("quantityUsed").toString()) : 0);
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(item -> {
                rec.setItem(item);
                int qty = rec.getQuantityUsed() == null ? 0 : rec.getQuantityUsed();
                item.setCurrentStock(Math.max(0, (item.getCurrentStock() == null ? 0 : item.getCurrentStock()) - qty));
                itemRepo.save(item);
            });
        return ResponseEntity.ok(repo.save(rec));
    }
}
