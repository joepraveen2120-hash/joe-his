package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.StockAudit;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockAuditRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/audits")
@RequiredArgsConstructor
public class StockAuditController {

    private final StockAuditRepository repo;
    private final InventoryItemRepository itemRepo;

    @GetMapping
    public List<StockAudit> getAll() { return repo.findAllByOrderByAuditDateDesc(); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        StockAudit audit = new StockAudit();
        audit.setAuditDate(LocalDate.now());
        audit.setAuditedBy((String) body.get("auditedBy"));
        audit.setRemarks((String) body.get("remarks"));
        audit.setSystemQuantity(body.get("systemQuantity") != null ? Integer.valueOf(body.get("systemQuantity").toString()) : 0);
        audit.setPhysicalQuantity(body.get("physicalQuantity") != null ? Integer.valueOf(body.get("physicalQuantity").toString()) : 0);
        audit.setDifference((audit.getPhysicalQuantity() == null ? 0 : audit.getPhysicalQuantity())
                - (audit.getSystemQuantity() == null ? 0 : audit.getSystemQuantity()));
        audit.setStatus("PENDING");
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(audit::setItem);
        return ResponseEntity.ok(repo.save(audit));
    }

    @PatchMapping("/{id}/adjust")
    public ResponseEntity<?> adjust(@PathVariable Long id) {
        return repo.findById(id).map(audit -> {
            if ("ADJUSTED".equals(audit.getStatus()))
                return ResponseEntity.badRequest().body(Map.of("message", "Already adjusted"));
            audit.setStatus("ADJUSTED");
            if (audit.getItem() != null && audit.getPhysicalQuantity() != null) {
                audit.getItem().setCurrentStock(audit.getPhysicalQuantity());
                itemRepo.save(audit.getItem());
            }
            return ResponseEntity.ok(repo.save(audit));
        }).orElse(ResponseEntity.notFound().build());
    }
}
