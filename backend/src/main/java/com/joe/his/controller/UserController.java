package com.joe.his.controller;

import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.DepartmentRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.RecordNumbers;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('USERS_VIEW')")
public class UserController {

    private final AppUserRepository userRepo;
    private final DepartmentRepository deptRepo;
    private final DoctorRepository doctorRepo;
    private final PasswordEncoder passwordEncoder;
    private final RecordNumbers numbers;
    private final PermissionGuard perm;

    // The Staff Directory (masters) shows this list too
    @GetMapping
    @PreAuthorize("@perm.has('USERS_VIEW', 'MASTERS_VIEW')")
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
    @PreAuthorize("@perm.has('USERS_CREATE')")
    public ResponseEntity<?> create(@RequestBody AppUser user) {
        if (userRepo.existsByUsername(user.getUsername()))
            return ResponseEntity.badRequest().body("Username already exists");
        user.setPassword(encoded(user.getPassword()));
        if (user.getDepartment() != null && user.getDepartment().getId() != null)
            deptRepo.findById(user.getDepartment().getId()).ifPresent(user::setDepartment);
        AppUser saved = userRepo.save(user);
        if (saved.getRole() == AppUser.Role.DOCTOR) syncDoctor(saved);
        return ResponseEntity.ok(saved);
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.has('USERS_EDIT')")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody AppUser updated) {
        return userRepo.findById(id).map(u -> {
            boolean own = id.equals(perm.currentId());
            if (own && !"ACTIVE".equals(updated.getStatus())) throw ApiException.conflict("You cannot switch off your own account.");
            if (own && updated.getRole() != u.getRole()) throw ApiException.conflict("You cannot change your own role. Ask another administrator.");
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
                u.setPassword(encoded(updated.getPassword()));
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

            if (doc == null) doc = new Doctor();
            doc.setFirstName(user.getFirstName());
            doc.setLastName(user.getLastName());
            // What the login leaves empty stays as it is in the Staff Directory: fees and departments are needed for billing and referrals
            if (given(user.getEmail())) doc.setEmail(user.getEmail());
            if (given(user.getPhone())) doc.setMobile(user.getPhone());
            if (given(user.getSpecialization())) doc.setSpecialization(user.getSpecialization());
            if (given(user.getLicenseNumber())) doc.setLicenseNumber(user.getLicenseNumber());
            if (user.getConsultationFee() != null) doc.setConsultationFee(user.getConsultationFee());
            if (user.getDepartment() != null) doc.setDepartment(user.getDepartment());
            if (given(user.getStatus())) doc.setStatus(user.getStatus());
            if (doc.getId() == null) numbers.save(RecordNumbers.Kind.DOCTOR, doc, Doctor::setDoctorId, doctorRepo);
            else doctorRepo.save(doc);
        } catch (Exception ignored) {}
    }

    private String encoded(String password) {
        if (password == null || password.length() < 6) throw ApiException.badRequest("The password needs at least 6 characters");
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) throw ApiException.badRequest("The password is too long");   // BCrypt reads no further
        return passwordEncoder.encode(password);
    }

    private static boolean given(String text) { return text != null && !text.isBlank(); }

    // GET permissions for a user
    @GetMapping("/{id}/permissions")
    public ResponseEntity<Set<String>> getPermissions(@PathVariable Long id) {
        return userRepo.findById(id)
                .map(u -> ResponseEntity.ok(u.getPermissions()))
                .orElse(ResponseEntity.notFound().build());
    }

    // SET permissions for a user (replaces entire set)
    @PutMapping("/{id}/permissions")
    @PreAuthorize("@perm.has('USERS_EDIT')")
    public ResponseEntity<?> setPermissions(@PathVariable Long id, @RequestBody Map<String, Set<String>> body) {
        return userRepo.findById(id).map(u -> {
            Set<String> perms = body.get("permissions");
            if (id.equals(perm.currentId()) && u.getRole() != AppUser.Role.ADMIN && (perms == null || !perms.containsAll(Set.of("USERS_VIEW", "USERS_EDIT"))))
                throw ApiException.conflict("You cannot take the right to manage users from yourself.");
            u.getPermissions().clear();
            if (perms != null) u.getPermissions().addAll(perms);
            return ResponseEntity.ok(userRepo.save(u));
        }).orElse(ResponseEntity.notFound().build());
    }

    // Reset password
    @PutMapping("/{id}/reset-password")
    @PreAuthorize("@perm.has('USERS_EDIT')")
    public ResponseEntity<?> resetPassword(@PathVariable Long id, @RequestBody Map<String, String> body) {
        String newPass = body.get("password");
        if (newPass == null || newPass.isBlank())
            return ResponseEntity.badRequest().body("Password is required");
        return userRepo.findById(id).map(u -> {
            u.setPassword(encoded(newPass));
            return ResponseEntity.ok(userRepo.save(u));
        }).orElse(ResponseEntity.notFound().build());
    }
}
