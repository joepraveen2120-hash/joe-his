package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.service.Stock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/items")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class InventoryItemController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT', 'PHARMACY_EDIT')";

    private final InventoryItemRepository repo;
    private final Stock stock;

    @GetMapping
    public List<InventoryItem> getAll() { return repo.findAll(); }

    @GetMapping("/active")
    public List<InventoryItem> getActive() { return repo.findByStatusOrderById("ACTIVE"); }

    @GetMapping("/search")
    public List<InventoryItem> search(@RequestParam String q) { return repo.search(q); }

    @GetMapping("/reorder")
    public List<InventoryItem> getReorderItems() { return repo.findReorderItems(); }

    /** What the pharmacy already has under this code starts with the stock there. */
    @PostMapping
    @PreAuthorize(CREATE)
    @Transactional
    public ResponseEntity<?> create(@RequestBody InventoryItem item) {
        item.setItemCode(Stock.code(item.getItemCode()));
        if (item.getItemCode().isEmpty()) return refuse("Item code is required");
        stock.lock(List.of(item.getItemCode()));
        if (repo.existsByItemCode(item.getItemCode())) return refuse("Item code already exists");
        if (item.getCurrentStock() == null) item.setCurrentStock(0);
        String problem = stock.start(item);
        if (problem != null) return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("question", "sameGoods", "message", problem));
        return ResponseEntity.ok(repo.save(item));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody InventoryItem body) {
        return repo.findById(id).map(i -> {
            stock.lock(i);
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
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> adjustStock(@PathVariable Long id, @RequestParam int delta) {
        return repo.findById(id).map(i -> {
            stock.change(i, delta);
            return ResponseEntity.ok(i);
        }).orElse(ResponseEntity.notFound().build());
    }

    private static ResponseEntity<?> refuse(String why) { return ResponseEntity.badRequest().body(Map.of("message", why)); }
}
