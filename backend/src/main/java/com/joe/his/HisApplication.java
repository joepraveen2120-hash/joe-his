package com.joe.his;

import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.security.crypto.password.PasswordEncoder;

@SpringBootApplication
public class HisApplication {

    public static void main(String[] args) {
        SpringApplication.run(HisApplication.class, args);
    }

    // Creates admin user on first startup if none exists
    @Bean
    CommandLineRunner seedAdmin(AppUserRepository userRepo, PasswordEncoder encoder) {
        return args -> {
            if (userRepo.findByUsername("admin").isEmpty()) {
                AppUser admin = new AppUser();
                admin.setUsername("admin");
                admin.setPassword(encoder.encode("admin123"));
                admin.setFirstName("Admin");
                admin.setLastName("User");
                admin.setRole(AppUser.Role.ADMIN);
                admin.setStatus("ACTIVE");
                userRepo.save(admin);
                System.out.println("==> Admin user created: admin / admin123");
            }
        };
    }
}
