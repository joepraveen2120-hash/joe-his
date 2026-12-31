package com.joe.his;

import com.joe.his.config.DatabaseSetup;
import com.joe.his.controller.AuthController;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.common.OrderedRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.io.IOException;
import java.util.List;

@SpringBootApplication
@EnableJpaRepositories(repositoryBaseClass = OrderedRepository.class)
public class HisApplication {

    public static void main(String[] args) throws IOException {
        if (List.of(args).contains("--setup-database")) System.exit(DatabaseSetup.run());
        SpringApplication.run(HisApplication.class, args);
    }

    // Creates admin user on first startup if none exists
    @Bean
    CommandLineRunner seedAdmin(AppUserRepository userRepo, PasswordEncoder encoder) {
        return args -> {
            if (userRepo.findByUsername("admin").isEmpty()) {
                AppUser admin = new AppUser();
                admin.setUsername("admin");
                admin.setPassword(encoder.encode(AuthController.FIRST_PASSWORD));
                admin.setFirstName("Admin");
                admin.setLastName("User");
                admin.setRole(AppUser.Role.ADMIN);
                admin.setStatus("ACTIVE");
                userRepo.save(admin);
                System.out.println("==> Admin user created. The first login asks for a new password.");
            }
        };
    }
}
