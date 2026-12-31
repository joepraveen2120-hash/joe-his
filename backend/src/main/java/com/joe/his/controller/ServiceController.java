package com.joe.his.controller;

import com.joe.his.entity.master.Service;
import com.joe.his.repository.ServiceRepository;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/services")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class ServiceController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT')";

    private final ServiceRepository serviceRepo;

    @GetMapping
    public List<Service> getAll() { return serviceRepo.findAll(); }

    @GetMapping("/active")
    public List<Service> getActive() { return serviceRepo.findByStatusOrderById("ACTIVE"); }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<Service> create(@RequestBody Service service) {
        if (serviceRepo.existsByServiceCode(service.getServiceCode())) throw ApiException.badRequest("Service code already exists");
        return ResponseEntity.ok(serviceRepo.save(service));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<Service> update(@PathVariable Long id, @RequestBody Service updated) {
        return serviceRepo.findById(id).map(s -> {
            updated.setId(id);
            updated.setServiceCode(s.getServiceCode());
            return ResponseEntity.ok(serviceRepo.save(updated));
        }).orElse(ResponseEntity.notFound().build());
    }
}
