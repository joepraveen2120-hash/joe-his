package com.joe.his.controller;

import com.joe.his.dto.request.LoginRequest;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.security.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Nobody gets a token with the first password: it has to be replaced. */
class FirstPasswordTest {

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(4);
    private final AppUserRepository users = mock(AppUserRepository.class);
    private final JwtUtil jwt = mock(JwtUtil.class);
    private final AuthController auth = new AuthController(users, encoder, jwt);
    private final AppUser admin = new AppUser();

    @BeforeEach
    void anAdminWithTheFirstPassword() {
        admin.setUsername("admin");
        admin.setPassword(encoder.encode(AuthController.FIRST_PASSWORD));
        admin.setRole(AppUser.Role.ADMIN);
        when(users.findByUsername("admin")).thenReturn(Optional.of(admin));
        when(jwt.generateToken("admin", "ADMIN")).thenReturn("token");
    }

    @Test
    void asksForANewPassword() {
        assertEquals(409, login(AuthController.FIRST_PASSWORD, null));
        for (String bad : new String[]{"", "short", AuthController.FIRST_PASSWORD, "x".repeat(73)}) {
            assertEquals(400, login(AuthController.FIRST_PASSWORD, bad), bad);
        }
        verify(users, never()).save(any());
        verifyNoInteractions(jwt);
    }

    @Test
    void theNewPasswordReplacesTheFirst() {
        assertEquals(200, login(AuthController.FIRST_PASSWORD, "a better one"));
        assertEquals(401, login(AuthController.FIRST_PASSWORD, null));
        assertEquals(200, login("a better one", null));
    }

    @Test
    void aNewPasswordIsIgnoredWhenNobodyAskedForIt() {
        assertEquals(200, login(AuthController.FIRST_PASSWORD, "a better one"));
        assertEquals(200, login("a better one", "another one"));
        assertEquals(200, login("a better one", null));
        assertEquals(401, login("wrong", "another one"));
    }

    private int login(String password, String newPassword) {
        LoginRequest request = new LoginRequest();
        request.setUsername("admin");
        request.setPassword(password);
        request.setNewPassword(newPassword);
        return auth.login(request).getStatusCode().value();
    }
}
