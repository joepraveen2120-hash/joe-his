package com.joe.his.controller;

import com.joe.his.entity.master.Department;
import com.joe.his.repository.DepartmentRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/departments")
@RequiredArgsConstructor
public class DepartmentController {

    private final DepartmentRepository deptRepo;

    @GetMapping
    public List<Department> getAll() { return deptRepo.findAll(); }

    @GetMapping("/active")
    public List<Department> getActive() { return deptRepo.findByStatus("ACTIVE"); }

    @PostMapping
    public ResponseEntity<Department> create(@RequestBody Department dept) {
        if (deptRepo.existsByCode(dept.getCode()))
            return ResponseEntity.badRequest().build();
        return ResponseEntity.ok(deptRepo.save(dept));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Department> update(@PathVariable Long id, @RequestBody Department updated) {
        return deptRepo.findById(id).map(d -> {
            d.setName(updated.getName());
            d.setDescription(updated.getDescription());
            d.setStatus(updated.getStatus());
            return ResponseEntity.ok(deptRepo.save(d));
        }).orElse(ResponseEntity.notFound().build());
    }
}
