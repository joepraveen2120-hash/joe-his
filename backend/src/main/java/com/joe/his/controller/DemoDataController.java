package com.joe.his.controller;

import com.joe.his.demo.DemoSeeder;
import com.joe.his.util.ApiException;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

import static com.joe.his.util.BodyMapper.required;

/** Fills an empty installation with a fictional hospital for demonstrations and testing. */
@RestController
@RequestMapping("/api/demo-data")
@RequiredArgsConstructor
public class DemoDataController {

    private final DemoSeeder seeder;

    /** @param body password: the one shared password of all demo logins */
    @PostMapping("/seed")
    @PreAuthorize("@perm.isAdmin()")
    public Map<String, Object> seed(@RequestBody Map<String, Object> body) {
        String password = required(body, "password", "Password for the demo logins");
        if (password.length() < 8) throw ApiException.badRequest("Choose a password with at least 8 characters");
        return seeder.seed(password, HisClock.now());
    }

    /** Whether a demo hospital of an earlier version has modules that nobody has used yet. */
    @GetMapping("/more")
    @PreAuthorize("@perm.isAdmin()")
    public Map<String, Object> more() { return Map.of("possible", seeder.modulesAreEmpty()); }

    /** Sample patients for the emergency department and sample donors for the blood bank. */
    @PostMapping("/more")
    @PreAuthorize("@perm.isAdmin()")
    public Map<String, Object> addMore() { return seeder.addModules(HisClock.now()); }
}
