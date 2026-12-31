package com.joe.his.controller;

import com.joe.his.entity.master.Doctor;
import com.joe.his.repository.DoctorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/doctors")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class DoctorController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT')";

    private final DoctorRepository doctorRepo;

    @GetMapping
    public List<Doctor> getAll() { return doctorRepo.findAll(); }

    @GetMapping("/active")
    public List<Doctor> getActive(@RequestParam(required = false) String specialization) {
        if (specialization != null && !specialization.isBlank())
            return doctorRepo.findBySpecializationContainingIgnoreCaseAndStatusOrderById(specialization, "ACTIVE");
        return doctorRepo.findByStatusOrderById("ACTIVE");
    }

    @GetMapping("/department/{deptId}")
    public List<Doctor> getByDept(@PathVariable Long deptId) { return doctorRepo.findByDepartmentIdOrderById(deptId); }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<Doctor> create(@RequestBody Doctor doctor) {
        return ResponseEntity.ok(doctorRepo.save(doctor));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<Doctor> update(@PathVariable Long id, @RequestBody Doctor updated) {
        return doctorRepo.findById(id).map(d -> {
            updated.setId(id);
            updated.setDoctorId(d.getDoctorId());
            return ResponseEntity.ok(doctorRepo.save(updated));
        }).orElse(ResponseEntity.notFound().build());
    }
}
