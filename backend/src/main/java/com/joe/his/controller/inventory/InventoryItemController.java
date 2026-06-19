package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.repository.inventory.InventoryItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/items")
@RequiredArgsConstructor
public class InventoryItemController {

    private final InventoryItemRepository repo;

    @GetMapping
    public List<InventoryItem> getAll() { return repo.findAll(); }

    @GetMapping("/active")
    public List<InventoryItem> getActive() { return repo.findByStatus("ACTIVE"); }

    @GetMapping("/search")
    public List<InventoryItem> search(@RequestParam String q) { return repo.search(q); }

    @GetMapping("/reorder")
    public List<InventoryItem> getReorderItems() { return repo.findReorderItems(); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody InventoryItem item) {
        if (repo.existsByItemCode(item.getItemCode()))
            return ResponseEntity.badRequest().body(Map.of("message", "Item code already exists"));
        if (item.getCurrentStock() == null) item.setCurrentStock(0);
        return ResponseEntity.ok(repo.save(item));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody InventoryItem body) {
        return repo.findById(id).map(i -> {
            i.setItemName(body.getItemName());
            i.setGenericName(body.getGenericName());
            i.setCategory(body.getCategory());
            i.setSubCategory(body.getSubCategory());
            i.setUnitOfMeasure(body.getUnitOfMeasure());
            i.setManufacturer(body.getManufacturer());
            i.setBrand(body.getBrand());
            i.setHsnCode(body.getHsnCode());
            i.setGstPercentage(body.getGstPercentage());
            i.setMinimumStock(body.getMinimumStock());
            i.setMaximumStock(body.getMaximumStock());
            i.setReorderLevel(body.getReorderLevel());
            i.setStorageLocation(body.getStorageLocation());
            i.setStatus(body.getStatus());
            return ResponseEntity.ok(repo.save(i));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/stock")
    public ResponseEntity<?> adjustStock(@PathVariable Long id, @RequestParam int delta) {
        return repo.findById(id).map(i -> {
            i.setCurrentStock(Math.max(0, (i.getCurrentStock() == null ? 0 : i.getCurrentStock()) + delta));
            return ResponseEntity.ok(repo.save(i));
        }).orElse(ResponseEntity.notFound().build());
    }
}
