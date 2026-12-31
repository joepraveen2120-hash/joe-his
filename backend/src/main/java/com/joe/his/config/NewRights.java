package com.joe.his.config;

import com.joe.his.entity.common.CompletedStep;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.common.CompletedStepRepository;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

/**
 * Accounts that are older than the emergency department and the blood bank get the rights for them, once.
 * What an account may do already decides, not its role. A right that somebody takes away afterwards stays away.
 */
@Slf4j
@Component
@Order(2)
@RequiredArgsConstructor
public class NewRights implements ApplicationRunner {

    static final String STEP = "rights for emergency, blood bank and laboratory";

    private static final List<String> BLOOD_REQUESTS = List.of("BLOODBANK_VIEW", "BLOODBANK_CREATE");
    /** Who has the right on the left also gets those on the right. */
    static final Map<String, List<String>> FOLLOWS = Map.of(
            "TRIAGE_CREATE", List.of("EMERGENCY_VIEW", "EMERGENCY_CREATE", "EMERGENCY_EDIT"),
            "CHECKIN_CREATE", List.of("EMERGENCY_VIEW", "EMERGENCY_CREATE"),
            // The laboratory runs the blood bank, and reads the clinical record of the patients whose samples it tests
            "LAB_EDIT", List.of("BLOODBANK_VIEW", "BLOODBANK_CREATE", "BLOODBANK_EDIT", "EMR_VIEW"),
            "OPD_CREATE", BLOOD_REQUESTS, "NURSING_CREATE", BLOOD_REQUESTS, "IPD_CREATE", BLOOD_REQUESTS, "ICU_CREATE", BLOOD_REQUESTS, "OT_CREATE", BLOOD_REQUESTS);

    private final AppUserRepository users;
    private final CompletedStepRepository steps;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (steps.existsById(STEP)) return;
        int changed = 0;
        for (AppUser u : users.findAll()) {
            List<String> more = FOLLOWS.entrySet().stream().filter(e -> u.getPermissions().contains(e.getKey())).flatMap(e -> e.getValue().stream()).filter(r -> !u.getPermissions().contains(r)).distinct().toList();
            if (u.getRole() == AppUser.Role.ADMIN || more.isEmpty()) continue;
            u.getPermissions().addAll(more);
            changed++;
        }
        steps.save(new CompletedStep(STEP, HisClock.now()));
        if (changed > 0) log.info("{} accounts have the rights for the emergency department and the blood bank now", changed);
    }
}
