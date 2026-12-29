package com.joe.his.controller;

import com.joe.his.entity.master.Ward;
import com.joe.his.repository.WardRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/wards")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class WardController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT')";

    private final WardRepository wardRepo;

    @GetMapping
    public List<Ward> getAll() { return wardRepo.findAll(); }

    @GetMapping("/active")
    public List<Ward> getActive() { return wardRepo.findByStatus("ACTIVE"); }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<Ward> create(@RequestBody Ward ward) {
        return ResponseEntity.ok(wardRepo.save(ward));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<Ward> update(@PathVariable Long id, @RequestBody Ward updated) {
        return wardRepo.findById(id).map(w -> {
            updated.setId(id);
            return ResponseEntity.ok(wardRepo.save(updated));
        }).orElse(ResponseEntity.notFound().build());
    }
}
