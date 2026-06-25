package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.StockIssue;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockIssueRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/issues")
@RequiredArgsConstructor
public class StockIssueController {

    private final StockIssueRepository repo;
    private final InventoryItemRepository itemRepo;
    private final MedicineRepository medicineRepo;

    @GetMapping
    public List<StockIssue> getAll() { return repo.findAllByOrderByIssueDateDesc(); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        StockIssue issue = new StockIssue();
        issue.setIssueNumber("ISS" + LocalDate.now().toString().replace("-", "") +
                String.format("%04d", repo.count() + 1));
        issue.setIssueDate(LocalDate.now());
        issue.setDepartment((String) body.get("department"));
        issue.setBatchNumber((String) body.get("batchNumber"));
        issue.setIssuedBy((String) body.get("issuedBy"));
        issue.setRemarks((String) body.get("remarks"));
        issue.setQuantity(body.get("quantity") != null ? Integer.valueOf(body.get("quantity").toString()) : 0);
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(item -> {
                issue.setItem(item);
                // Deduct from stock
                int qty = issue.getQuantity() == null ? 0 : issue.getQuantity();
                item.setCurrentStock(Math.max(0, (item.getCurrentStock() == null ? 0 : item.getCurrentStock()) - qty));
                itemRepo.save(item);
                // Mirror to Medicine master
                if ("Medicine".equalsIgnoreCase(item.getCategory())) {
                    medicineRepo.findByMedicineCode(item.getItemCode()).ifPresent(med -> {
                        med.setStock(Math.max(0, (med.getStock() == null ? 0 : med.getStock()) - qty));
                        medicineRepo.save(med);
                    });
                }
            });
        issue.setStatus("ISSUED");
        return ResponseEntity.ok(repo.save(issue));
    }
}
