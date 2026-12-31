package com.joe.his.controller;

import com.joe.his.dto.request.LoginRequest;
import com.joe.his.dto.response.LoginResponse;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.security.JwtUtil;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    /** The admin of an empty database starts with this one. It is public: whoever logs in with it has to choose another. */
    public static final String FIRST_PASSWORD = "admin123";

    private final AppUserRepository userRepo;
    private final PasswordEncoder passwordEncoder;
    private final JwtUtil jwtUtil;

    @PostMapping("/login")
    @PreAuthorize("permitAll()")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest req) {
        AppUser user = userRepo.findByUsername(req.getUsername())
                .orElse(null);
        if (user == null || !passwordEncoder.matches(req.getPassword(), user.getPassword())) {
            return ResponseEntity.status(401).body("Invalid credentials");
        }
        if (!"ACTIVE".equals(user.getStatus())) {
            return ResponseEntity.status(403).body("Account is inactive");
        }
        if (FIRST_PASSWORD.equals(req.getPassword())) {
            String chosen = req.getNewPassword();
            if (chosen == null) {
                return ResponseEntity.status(409).body("Choose a new password");   // the login page now asks for one
            }
            String problem = problemWith(chosen, user.getUsername());
            if (problem != null) return ResponseEntity.badRequest().body(problem);
            user.setPassword(passwordEncoder.encode(chosen));
            userRepo.save(user);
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
                user.getLastName(),
                user.getDepartment() == null ? null : user.getDepartment().getName()
        ));
    }

    private static String problemWith(String password, String username) {
        if (password.length() < 8) return "The new password needs at least 8 characters";
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) return "The new password is too long";   // BCrypt reads no further
        if (password.equals(FIRST_PASSWORD) || password.equalsIgnoreCase(username)) return "Choose a password that is harder to guess";
        return null;
    }
}
