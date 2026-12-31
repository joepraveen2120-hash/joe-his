package com.joe.his.controller;

import com.joe.his.entity.master.Payer;
import com.joe.his.repository.PayerRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/payers")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class PayerController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT')";

    private final PayerRepository payerRepo;

    @GetMapping
    public List<Payer> getAll() { return payerRepo.findAll(); }

    @GetMapping("/active")
    public List<Payer> getActive() { return payerRepo.findByStatusOrderById("ACTIVE"); }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<?> create(@RequestBody Payer payer) {
        if (payerRepo.existsByPayerCode(payer.getPayerCode()))
            return ResponseEntity.badRequest().body("Payer code already exists");
        return ResponseEntity.ok(payerRepo.save(payer));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Payer updated) {
        return payerRepo.findById(id).map(p -> {
            p.setPayerName(updated.getPayerName());
            p.setPayerType(updated.getPayerType());
            p.setAddress(updated.getAddress());
            p.setPhone(updated.getPhone());
            p.setEmail(updated.getEmail());
            p.setContactPerson(updated.getContactPerson());
            p.setContactPhone(updated.getContactPhone());
            p.setDiscountPercent(updated.getDiscountPercent());
            p.setCreditLimit(updated.getCreditLimit());
            p.setNotes(updated.getNotes());
            p.setStatus(updated.getStatus());
            return ResponseEntity.ok(payerRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }
}
