package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.InventoryCategory;
import com.joe.his.repository.inventory.InventoryCategoryRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/categories")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class InventoryCategoryController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT', 'PHARMACY_EDIT')";

    private final InventoryCategoryRepository repo;

    @GetMapping
    public List<InventoryCategory> getAll() { return repo.findAll(); }

    @GetMapping("/active")
    public List<InventoryCategory> getActive() { return repo.findByStatusOrderById("ACTIVE"); }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<?> create(@RequestBody InventoryCategory cat) {
        if (repo.existsByCategoryCode(cat.getCategoryCode()))
            return ResponseEntity.badRequest().body(Map.of("message", "Category code already exists"));
        return ResponseEntity.ok(repo.save(cat));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody InventoryCategory body) {
        return repo.findById(id).map(c -> {
            c.setCategoryName(body.getCategoryName());
            c.setDescription(body.getDescription());
            c.setStatus(body.getStatus());
            return ResponseEntity.ok(repo.save(c));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@perm.has('MASTERS_DELETE', 'PHARMACY_DELETE')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        repo.deleteById(id);
        return ResponseEntity.ok().build();
    }
}
