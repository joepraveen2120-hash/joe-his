package com.joe.his.controller;

import com.joe.his.dto.request.LoginRequest;
import com.joe.his.dto.response.LoginResponse;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.security.JwtUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AppUserRepository userRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest req) {
        AppUser user = userRepo.findByUsername(req.getUsername())
                .orElse(null);
        if (user == null || !passwordEncoder.matches(req.getPassword(), user.getPassword())) {
            return ResponseEntity.status(401).body("Invalid credentials");
        }
        if (!"ACTIVE".equals(user.getStatus())) {
            return ResponseEntity.status(403).body("Account is inactive");
        }
        String token = jwtUtil.generateToken(user.getUsername(), user.getRole().name());
        return ResponseEntity.ok(new LoginResponse(
                user.getId(),
                token,
                user.getUsername(),
                user.getRole().name(),
                user.getFirstName() + " " + user.getLastName(),
                user.getPermissions(),
                user.getFirstName(),
                user.getLastName()
        ));
    }
}
