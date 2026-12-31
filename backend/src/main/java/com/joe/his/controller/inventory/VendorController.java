package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.Vendor;
import com.joe.his.repository.inventory.VendorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/vendors")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class VendorController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT', 'PHARMACY_EDIT')";

    private final VendorRepository repo;

    @GetMapping
    public List<Vendor> getAll() { return repo.findAll(); }

    @GetMapping("/active")
    public List<Vendor> getActive() { return repo.findByStatusOrderById("ACTIVE"); }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<?> create(@RequestBody Vendor vendor) {
        if (repo.existsByVendorCode(vendor.getVendorCode()))
            return ResponseEntity.badRequest().body(Map.of("message", "Vendor code already exists"));
        return ResponseEntity.ok(repo.save(vendor));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Vendor body) {
        return repo.findById(id).map(v -> {
            v.setVendorName(body.getVendorName());
            v.setContactPerson(body.getContactPerson());
            v.setPhoneNumber(body.getPhoneNumber());
            v.setEmail(body.getEmail());
            v.setGstNumber(body.getGstNumber());
            v.setPanNumber(body.getPanNumber());
            v.setAddress(body.getAddress());
            v.setPaymentTerms(body.getPaymentTerms());
            v.setStatus(body.getStatus());
            return ResponseEntity.ok(repo.save(v));
        }).orElse(ResponseEntity.notFound().build());
    }
}
