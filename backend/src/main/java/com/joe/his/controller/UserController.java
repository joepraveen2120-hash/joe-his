package com.joe.his.controller;

import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {

    private final AppUserRepository userRepo;
    private final PasswordEncoder passwordEncoder;

    @GetMapping
    public List<AppUser> getAll() { return userRepo.findAll(); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody AppUser user) {
        if (userRepo.existsByUsername(user.getUsername()))
            return ResponseEntity.badRequest().body("Username already exists");
        user.setPassword(passwordEncoder.encode(user.getPassword()));
        return ResponseEntity.ok(userRepo.save(user));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody AppUser updated) {
        return userRepo.findById(id).map(u -> {
            u.setFirstName(updated.getFirstName());
            u.setLastName(updated.getLastName());
            u.setRole(updated.getRole());
            u.setDepartment(updated.getDepartment());
            u.setEmail(updated.getEmail());
            u.setPhone(updated.getPhone());
            u.setStatus(updated.getStatus());
            if (updated.getPassword() != null && !updated.getPassword().isBlank())
                u.setPassword(passwordEncoder.encode(updated.getPassword()));
            return ResponseEntity.ok(userRepo.save(u));
        }).orElse(ResponseEntity.notFound().build());
    }
}
