package com.joe.his.repository;

import com.joe.his.entity.user.AppUser;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {
    Optional<AppUser> findByUsername(String username);
    boolean existsByUsername(String username);
    boolean existsByEmailEndingWith(String domain);
    List<AppUser> findByRoleAndFirstNameAndLastNameOrderById(AppUser.Role role, String firstName, String lastName);
    List<AppUser> findByEmailOrderById(String email);
    List<AppUser> findByRoleOrderById(AppUser.Role role);
}
