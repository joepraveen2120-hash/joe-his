package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.entity.inventory.PurchaseRequisition;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.PurchaseRequisitionRepository;
import com.joe.his.service.RecordNumbers;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/purchase-requisitions")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class PurchaseRequisitionController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT', 'PHARMACY_EDIT')";

    private final PurchaseRequisitionRepository repo;
    private final RecordNumbers numbers;
    private final InventoryItemRepository itemRepo;

    @GetMapping
    public List<PurchaseRequisition> getAll() { return repo.findAllByOrderByRequestDateDescIdDesc(); }

    @GetMapping("/status/{status}")
    public List<PurchaseRequisition> getByStatus(@PathVariable String status) {
        return repo.findByStatusOrderByRequestDateDescIdDesc(status);
    }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        PurchaseRequisition pr = new PurchaseRequisition();
        pr.setRequestDate(LocalDate.now());
        pr.setDepartment((String) body.get("department"));
        pr.setRequestedBy((String) body.get("requestedBy"));
        pr.setQuantity(body.get("quantity") != null ? Integer.valueOf(body.get("quantity").toString()) : null);
        pr.setPriority(body.getOrDefault("priority", "NORMAL").toString());
        pr.setRemarks((String) body.get("remarks"));
        pr.setStatus("PENDING");
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(pr::setItem);
        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.PURCHASE_REQUISITION, pr, PurchaseRequisition::setPrNumber, repo));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateStatus(@PathVariable Long id, @RequestParam String status) {
        return repo.findById(id).map(pr -> {
            pr.setStatus(status);
            return ResponseEntity.ok(repo.save(pr));
        }).orElse(ResponseEntity.notFound().build());
    }
}
