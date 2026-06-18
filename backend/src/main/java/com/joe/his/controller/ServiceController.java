package com.joe.his.controller;

import com.joe.his.entity.master.Service;
import com.joe.his.repository.ServiceRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/services")
@RequiredArgsConstructor
public class ServiceController {

    private final ServiceRepository serviceRepo;

    @GetMapping
    public List<Service> getAll() { return serviceRepo.findAll(); }

    @GetMapping("/active")
    public List<Service> getActive() { return serviceRepo.findByStatus("ACTIVE"); }

    @PostMapping
    public ResponseEntity<Service> create(@RequestBody Service service) {
        if (serviceRepo.existsByServiceCode(service.getServiceCode()))
            return ResponseEntity.badRequest().build();
        return ResponseEntity.ok(serviceRepo.save(service));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Service> update(@PathVariable Long id, @RequestBody Service updated) {
        return serviceRepo.findById(id).map(s -> {
            updated.setId(id);
            updated.setServiceCode(s.getServiceCode());
            return ResponseEntity.ok(serviceRepo.save(updated));
        }).orElse(ResponseEntity.notFound().build());
    }
}
