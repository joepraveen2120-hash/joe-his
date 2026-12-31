package com.joe.his.config;

import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.common.CompletedStepRepository;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Accounts that exist already get the rights for the new modules once. */
class NewRightsTest {

    private final AppUserRepository users = mock(AppUserRepository.class);
    private final CompletedStepRepository steps = mock(CompletedStepRepository.class);
    private final NewRights step = new NewRights(users, steps);

    @Test
    void theRightsFollowFromWhatAnAccountMayDoAlready() {
        AppUser laboratory = user(AppUser.Role.LAB_TECHNICIAN, "LAB_VIEW", "LAB_CREATE", "LAB_EDIT"), nurse = user(AppUser.Role.NURSE, "TRIAGE_CREATE", "NURSING_CREATE"), desk = user(AppUser.Role.RECEPTIONIST, "CHECKIN_CREATE"), records = user(AppUser.Role.RECEPTIONIST, "MRD_VIEW", "MRD_EDIT"), admin = user(AppUser.Role.ADMIN, "TRIAGE_CREATE");
        when(users.findAll()).thenReturn(List.of(laboratory, nurse, desk, records, admin));
        step.run(null);
        assertEquals(Set.of("LAB_VIEW", "LAB_CREATE", "LAB_EDIT", "EMR_VIEW", "BLOODBANK_VIEW", "BLOODBANK_CREATE", "BLOODBANK_EDIT"), rights(laboratory), "The laboratory reads the clinical record and cannot change it");
        assertEquals(Set.of("TRIAGE_CREATE", "NURSING_CREATE", "EMERGENCY_VIEW", "EMERGENCY_CREATE", "EMERGENCY_EDIT", "BLOODBANK_VIEW", "BLOODBANK_CREATE"), rights(nurse));
        assertEquals(Set.of("CHECKIN_CREATE", "EMERGENCY_VIEW", "EMERGENCY_CREATE"), rights(desk));
        assertEquals(Set.of("MRD_VIEW", "MRD_EDIT"), rights(records), "A role alone gives nothing");
        assertEquals(Set.of("TRIAGE_CREATE"), rights(admin), "The admin may do everything anyway");
        verify(steps).save(any());
    }

    @Test
    void aRightThatWasTakenAwayStaysAway() {
        when(steps.existsById(NewRights.STEP)).thenReturn(true);
        step.run(null);
        verifyNoInteractions(users);
    }

    private static Set<String> rights(AppUser u) { return new HashSet<>(u.getPermissions()); }

    private static AppUser user(AppUser.Role role, String... rights) {
        AppUser u = new AppUser();
        u.setRole(role);
        u.setPermissions(new HashSet<>(Set.of(rights)));
        return u;
    }
}
