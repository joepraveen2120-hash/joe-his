package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.StockIssue;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockIssueRepository;
import com.joe.his.service.RecordNumbers;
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
@RequestMapping("/api/inventory/issues")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class StockIssueController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";

    private final StockIssueRepository repo;
    private final RecordNumbers numbers;
    private final InventoryItemRepository itemRepo;
    private final Stock stock;

    @GetMapping
    public List<StockIssue> getAll() { return repo.findAllByOrderByIssueDateDescIdDesc(); }

    @PostMapping
    @PreAuthorize(CREATE)
    @Transactional
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        StockIssue issue = new StockIssue();
        issue.setIssueDate(LocalDate.now());
        issue.setDepartment((String) body.get("department"));
        issue.setBatchNumber((String) body.get("batchNumber"));
        issue.setIssuedBy((String) body.get("issuedBy"));
        issue.setRemarks((String) body.get("remarks"));
        issue.setQuantity(body.get("quantity") != null ? Integer.valueOf(body.get("quantity").toString()) : 0);
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(item -> {
                issue.setItem(item);
                stock.change(item, -issue.getQuantity());
            });
        issue.setStatus("ISSUED");
        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.STOCK_ISSUE, issue, StockIssue::setIssueNumber, repo));
    }
}
