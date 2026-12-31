package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.StockAudit;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockAuditRepository;
import com.joe.his.service.Stock;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/audits")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class StockAuditController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT', 'PHARMACY_EDIT')";

    private final StockAuditRepository repo;
    private final InventoryItemRepository itemRepo;
    private final Stock stock;
    private final EntityManager em;

    @GetMapping
    public List<StockAudit> getAll() { return repo.findAllByOrderByAuditDateDescIdDesc(); }

    @PostMapping
    @PreAuthorize(CREATE)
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
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> adjust(@PathVariable Long id) {
        return repo.findById(id).map(audit -> {
            if (audit.getItem() != null) {
                stock.lock(audit.getItem());
                em.refresh(audit); // may have been adjusted while this waited
            }
            if ("ADJUSTED".equals(audit.getStatus()))
                return ResponseEntity.badRequest().body(Map.of("message", "Already adjusted"));
            audit.setStatus("ADJUSTED");
            if (audit.getItem() != null && audit.getPhysicalQuantity() != null)
                stock.set(audit.getItem(), audit.getPhysicalQuantity());
            return ResponseEntity.ok(repo.save(audit));
        }).orElse(ResponseEntity.notFound().build());
    }
}
