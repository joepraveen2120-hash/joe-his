package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.ConsumptionRecord;
import com.joe.his.repository.inventory.ConsumptionRecordRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.service.Stock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/consumption")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class ConsumptionRecordController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";

    private final ConsumptionRecordRepository repo;
    private final InventoryItemRepository itemRepo;
    private final Stock stock;

    @GetMapping
    public List<ConsumptionRecord> getAll() { return repo.findAllByOrderByConsumptionDateDescIdDesc(); }

    @PostMapping
    @PreAuthorize(CREATE)
    @Transactional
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
                stock.change(item, -rec.getQuantityUsed());
            });
        return ResponseEntity.ok(repo.save(rec));
    }
}
