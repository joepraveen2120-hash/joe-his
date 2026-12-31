package com.joe.his.controller;

import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.DepartmentRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.RecordNumbers;
import com.joe.his.util.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.HashSet;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Nobody locks themselves out of the user accounts. */
class UserRulesTest {

    private final AppUserRepository users = mock(AppUserRepository.class);
    private final PermissionGuard perm = mock(PermissionGuard.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);
    private final UserController controller = new UserController(users, mock(DepartmentRepository.class), mock(DoctorRepository.class), encoder, mock(RecordNumbers.class), perm);
    private final AppUser me = user(1L, AppUser.Role.CASHIER), other = user(2L, AppUser.Role.CASHIER);

    @BeforeEach
    void signedIn() {
        when(perm.currentId()).thenReturn(1L);
        when(users.findById(1L)).thenReturn(Optional.of(me));
        when(users.findById(2L)).thenReturn(Optional.of(other));
        when(users.save(any())).thenAnswer(call -> call.getArgument(0));
        when(encoder.encode(any())).thenAnswer(call -> "#" + call.getArgument(0));
    }

    @Test
    void theOwnAccountStaysOnAndKeepsItsRole() {
        AppUser off = user(null, AppUser.Role.CASHIER);
        off.setStatus("INACTIVE");
        refused(() -> controller.update(1L, off));
        refused(() -> controller.update(1L, user(null, AppUser.Role.NURSE)));
        assertEquals("INACTIVE", ((AppUser) controller.update(2L, off).getBody()).getStatus());
        assertEquals(AppUser.Role.NURSE, ((AppUser) controller.update(2L, user(null, AppUser.Role.NURSE)).getBody()).getRole());
        assertEquals(AppUser.Role.CASHIER, ((AppUser) controller.update(1L, user(null, AppUser.Role.CASHIER)).getBody()).getRole());
    }

    @Test
    void theOwnRightToManageUsersStays() {
        refused(() -> controller.setPermissions(1L, Map.of("permissions", Set.of("USERS_VIEW", "BILLING_VIEW"))));
        controller.setPermissions(1L, Map.of("permissions", Set.of("USERS_VIEW", "USERS_EDIT")));
        assertEquals(Set.of("USERS_VIEW", "USERS_EDIT"), me.getPermissions());
        controller.setPermissions(2L, Map.of("permissions", Set.of("BILLING_VIEW")));
        assertEquals(Set.of("BILLING_VIEW"), other.getPermissions());
    }

    @Test
    void aPasswordHasSixCharactersOrMore() {
        refused(() -> controller.resetPassword(2L, Map.of("password", "short")));
        refused(() -> controller.resetPassword(2L, Map.of("password", "x".repeat(73))));
        controller.resetPassword(2L, Map.of("password", "longer"));
        assertEquals("#longer", other.getPassword());
    }

    private static void refused(Executable what) { assertThrows(ApiException.class, what); }

    private static AppUser user(Long id, AppUser.Role role) {
        AppUser u = new AppUser();
        u.setId(id);
        u.setRole(role);
        u.setFirstName("Asha");
        u.setLastName("Rao");
        u.setStatus("ACTIVE");
        u.setPermissions(new HashSet<>(Set.of("USERS_VIEW", "USERS_EDIT", "BILLING_VIEW")));
        return u;
    }
}
