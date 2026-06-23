package com.joe.his.repository;

import com.joe.his.entity.user.AppUser;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {
    Optional<AppUser> findByUsername(String username);
    boolean existsByUsername(String username);
    List<AppUser> findByRoleAndFirstNameAndLastName(AppUser.Role role, String firstName, String lastName);
    List<AppUser> findByEmail(String email);
    List<AppUser> findByRole(AppUser.Role role);
}
