package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.StockBatch;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/batches")
@RequiredArgsConstructor
public class StockBatchController {

    private final StockBatchRepository repo;
    private final InventoryItemRepository itemRepo;

    @GetMapping
    public List<StockBatch> getAll() { return repo.findAll(); }

    @GetMapping("/item/{itemId}")
    public List<StockBatch> getByItem(@PathVariable Long itemId) { return repo.findByItemId(itemId); }

    @GetMapping("/expiring")
    public List<StockBatch> getExpiring(@RequestParam(defaultValue = "90") int days) {
        return repo.findExpiringBefore(LocalDate.now().plusDays(days));
    }

    // Recalculate currentStock for all items from their active batches
    @PostMapping("/sync-stock")
    public ResponseEntity<?> syncStock() {
        itemRepo.findAll().forEach(item -> {
            int total = repo.findByItemId(item.getId()).stream()
                .filter(b -> "ACTIVE".equals(b.getStatus()))
                .mapToInt(b -> b.getQuantityAvailable() == null ? 0 : b.getQuantityAvailable())
                .sum();
            item.setCurrentStock(total);
            itemRepo.save(item);
        });
        return ResponseEntity.ok(java.util.Map.of("message", "Stock synced"));
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        StockBatch batch = new StockBatch();
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(batch::setItem);
        batch.setBatchNumber((String) body.get("batchNumber"));
        if (body.get("manufacturingDate") != null) batch.setManufacturingDate(LocalDate.parse(body.get("manufacturingDate").toString()));
        if (body.get("expiryDate") != null) batch.setExpiryDate(LocalDate.parse(body.get("expiryDate").toString()));
        if (body.get("purchaseCost") != null) batch.setPurchaseCost(new BigDecimal(body.get("purchaseCost").toString()));
        if (body.get("sellingCost") != null) batch.setSellingCost(new BigDecimal(body.get("sellingCost").toString()));
        int qty = body.get("quantityAvailable") != null ? Integer.valueOf(body.get("quantityAvailable").toString()) : 0;
        batch.setQuantityAvailable(qty);
        batch.setQuantityReserved(0);
        batch.setQuantityIssued(0);
        batch.setStatus("ACTIVE");
        StockBatch saved = repo.save(batch);
        // Sync item currentStock — sum all active batch quantities
        if (saved.getItem() != null) {
            int total = repo.findByItemId(saved.getItem().getId()).stream()
                .filter(b -> "ACTIVE".equals(b.getStatus()))
                .mapToInt(b -> b.getQuantityAvailable() == null ? 0 : b.getQuantityAvailable())
                .sum();
            saved.getItem().setCurrentStock(total);
            itemRepo.save(saved.getItem());
        }
        return ResponseEntity.ok(saved);
    }
}
