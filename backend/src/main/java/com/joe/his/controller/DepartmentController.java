package com.joe.his.controller;

import com.joe.his.entity.master.Department;
import com.joe.his.repository.DepartmentRepository;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/departments")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class DepartmentController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT')";

    private final DepartmentRepository deptRepo;

    @GetMapping
    public List<Department> getAll() { return deptRepo.findAll(); }

    @GetMapping("/active")
    public List<Department> getActive() { return deptRepo.findByStatusOrderById("ACTIVE"); }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<Department> create(@RequestBody Department dept) {
        if (deptRepo.existsByCode(dept.getCode())) throw ApiException.badRequest("Department code already exists");
        return ResponseEntity.ok(deptRepo.save(dept));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<Department> update(@PathVariable Long id, @RequestBody Department updated) {
        return deptRepo.findById(id).map(d -> {
            d.setName(updated.getName());
            d.setDescription(updated.getDescription());
            d.setStatus(updated.getStatus());
            return ResponseEntity.ok(deptRepo.save(d));
        }).orElse(ResponseEntity.notFound().build());
    }
}
