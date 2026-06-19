package com.joe.his.controller;

import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.DepartmentRepository;
import com.joe.his.repository.DoctorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final AppUserRepository userRepo;
    private final DepartmentRepository deptRepo;
    private final DoctorRepository doctorRepo;
    private final PasswordEncoder passwordEncoder;

    @GetMapping
    public List<AppUser> getAll(@RequestParam(required = false) String role) {
        if (role != null && !role.isBlank()) {
            try {
                AppUser.Role r = AppUser.Role.valueOf(role.toUpperCase());
                return userRepo.findAll().stream().filter(u -> u.getRole() == r).toList();
            } catch (IllegalArgumentException ignored) {}
        }
        return userRepo.findAll();
    }

    @GetMapping("/{id}")
    public ResponseEntity<AppUser> getOne(@PathVariable Long id) {
        return userRepo.findById(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody AppUser user) {
        if (userRepo.existsByUsername(user.getUsername()))
            return ResponseEntity.badRequest().body("Username already exists");
        user.setPassword(passwordEncoder.encode(user.getPassword()));
        if (user.getDepartment() != null && user.getDepartment().getId() != null)
            deptRepo.findById(user.getDepartment().getId()).ifPresent(user::setDepartment);
        AppUser saved = userRepo.save(user);
        if (saved.getRole() == AppUser.Role.DOCTOR) syncDoctor(saved);
        return ResponseEntity.ok(saved);
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody AppUser updated) {
        return userRepo.findById(id).map(u -> {
            u.setFirstName(updated.getFirstName());
            u.setLastName(updated.getLastName());
            u.setRole(updated.getRole());
            u.setEmail(updated.getEmail());
            u.setPhone(updated.getPhone());
            u.setStatus(updated.getStatus());
            u.setSpecialization(updated.getSpecialization());
            u.setLicenseNumber(updated.getLicenseNumber());
            u.setConsultationFee(updated.getConsultationFee());
            if (updated.getDepartment() != null && updated.getDepartment().getId() != null)
                deptRepo.findById(updated.getDepartment().getId()).ifPresent(u::setDepartment);
            else
                u.setDepartment(null);
            if (updated.getPassword() != null && !updated.getPassword().isBlank())
                u.setPassword(passwordEncoder.encode(updated.getPassword()));
            AppUser saved = userRepo.save(u);
            if (saved.getRole() == AppUser.Role.DOCTOR) syncDoctor(saved);
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    private void syncDoctor(AppUser user) {
        try {
            // Find existing doctor record by email or name match
            Doctor doc = doctorRepo.findAll().stream()
                .filter(d -> (user.getEmail() != null && user.getEmail().equalsIgnoreCase(d.getEmail()))
                          || (user.getFirstName() + " " + user.getLastName())
                              .equalsIgnoreCase(d.getFirstName() + " " + d.getLastName()))
                .findFirst()
                .orElse(null);

            if (doc == null) {
                String doctorId = "DOC" + System.currentTimeMillis() % 100000;
                doc = new Doctor();
                doc.setDoctorId(doctorId);
            }
            doc.setFirstName(user.getFirstName());
            doc.setLastName(user.getLastName());
            doc.setEmail(user.getEmail());
            doc.setMobile(user.getPhone());
            doc.setSpecialization(user.getSpecialization());
            doc.setLicenseNumber(user.getLicenseNumber());
            doc.setConsultationFee(user.getConsultationFee());
            doc.setDepartment(user.getDepartment());
            doc.setStatus(user.getStatus());
            doctorRepo.save(doc);
        } catch (Exception ignored) {}
    }

    // GET permissions for a user
    @GetMapping("/{id}/permissions")
    public ResponseEntity<Set<String>> getPermissions(@PathVariable Long id) {
        return userRepo.findById(id)
                .map(u -> ResponseEntity.ok(u.getPermissions()))
                .orElse(ResponseEntity.notFound().build());
    }

    // SET permissions for a user (replaces entire set)
    @PutMapping("/{id}/permissions")
    public ResponseEntity<?> setPermissions(@PathVariable Long id, @RequestBody Map<String, Set<String>> body) {
        return userRepo.findById(id).map(u -> {
            Set<String> perms = body.get("permissions");
            u.getPermissions().clear();
            if (perms != null) u.getPermissions().addAll(perms);
            return ResponseEntity.ok(userRepo.save(u));
        }).orElse(ResponseEntity.notFound().build());
    }

    // Reset password
    @PutMapping("/{id}/reset-password")
    public ResponseEntity<?> resetPassword(@PathVariable Long id, @RequestBody Map<String, String> body) {
        String newPass = body.get("password");
        if (newPass == null || newPass.isBlank())
            return ResponseEntity.badRequest().body("Password is required");
        return userRepo.findById(id).map(u -> {
            u.setPassword(passwordEncoder.encode(newPass));
            return ResponseEntity.ok(userRepo.save(u));
        }).orElse(ResponseEntity.notFound().build());
    }
}
