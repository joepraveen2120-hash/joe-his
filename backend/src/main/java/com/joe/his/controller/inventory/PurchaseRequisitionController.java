package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.entity.inventory.PurchaseRequisition;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.PurchaseRequisitionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/purchase-requisitions")
@RequiredArgsConstructor
public class PurchaseRequisitionController {

    private final PurchaseRequisitionRepository repo;
    private final InventoryItemRepository itemRepo;

    @GetMapping
    public List<PurchaseRequisition> getAll() { return repo.findAllByOrderByRequestDateDesc(); }

    @GetMapping("/status/{status}")
    public List<PurchaseRequisition> getByStatus(@PathVariable String status) {
        return repo.findByStatusOrderByRequestDateDesc(status);
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        PurchaseRequisition pr = new PurchaseRequisition();
        String prNum = "PR" + LocalDate.now().toString().replace("-", "") +
                String.format("%04d", repo.count() + 1);
        pr.setPrNumber(prNum);
        pr.setRequestDate(LocalDate.now());
        pr.setDepartment((String) body.get("department"));
        pr.setRequestedBy((String) body.get("requestedBy"));
        pr.setQuantity(body.get("quantity") != null ? Integer.valueOf(body.get("quantity").toString()) : null);
        pr.setPriority(body.getOrDefault("priority", "NORMAL").toString());
        pr.setRemarks((String) body.get("remarks"));
        pr.setStatus("PENDING");
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(pr::setItem);
        return ResponseEntity.ok(repo.save(pr));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<?> updateStatus(@PathVariable Long id, @RequestParam String status) {
        return repo.findById(id).map(pr -> {
            pr.setStatus(status);
            return ResponseEntity.ok(repo.save(pr));
        }).orElse(ResponseEntity.notFound().build());
    }
}
