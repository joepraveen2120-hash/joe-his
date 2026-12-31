package com.joe.his.controller;

import com.joe.his.entity.master.Ward;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.WardRepository;
import com.joe.his.util.ApiException;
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
    private final AdmissionRepository admissionRepo;

    @GetMapping
    public List<Ward> getAll() { return wardRepo.findAll(); }

    @GetMapping("/active")
    public List<Ward> getActive() { return wardRepo.findByStatusOrderById("ACTIVE"); }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<Ward> create(@RequestBody Ward ward) {
        if (wardRepo.existsByWardCode(ward.getWardCode())) throw ApiException.badRequest("Ward code already exists");
        return ResponseEntity.ok(wardRepo.save(ward));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<Ward> update(@PathVariable Long id, @RequestBody Ward updated) {
        return wardRepo.findById(id).map(w -> {
            if ("ACTIVE".equals(w.getStatus()) && !"ACTIVE".equals(updated.getStatus())) {
                long inside = admissionRepo.findInHouse().stream().filter(a -> a.getWard() != null && id.equals(a.getWard().getId())).count();
                if (inside > 0) throw ApiException.conflict((inside == 1 ? "1 patient is" : inside + " patients are") + " in this ward. It can be switched off when it is empty.");
            }
            updated.setId(id);
            updated.setWardCode(w.getWardCode());
            return ResponseEntity.ok(wardRepo.save(updated));
        }).orElse(ResponseEntity.notFound().build());
    }
}
