package com.joe.his.service;

import com.joe.his.entity.common.HospitalSettings;
import com.joe.his.repository.common.HospitalSettingsRepository;
import com.joe.his.util.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** The name of the hospital and the rules it works by. */
class HospitalRulesTest {

    private final HospitalSettingsRepository repo = mock(HospitalSettingsRepository.class);
    private final HospitalRules rules = new HospitalRules(repo, mock(ActivityService.class));

    @BeforeEach
    void nothingSavedYet() {
        when(repo.findById(any())).thenReturn(Optional.empty());
        when(repo.save(any())).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void theUsualValuesCountUntilSomebodySaves() {
        HospitalSettings s = rules.get();
        assertEquals("Joe HIS", s.getName());
        assertEquals(List.of(0, 10, 30, 60, 120), List.of(s.minutesFor(1), s.minutesFor(2), s.minutesFor(3), s.minutesFor(4), s.minutesFor(5)));
    }

    @Test
    void onePartIsSavedWithoutTouchingTheOthers() {
        HospitalSettings s = rules.save(new HospitalRules.Form(null, null, new HospitalRules.Theatre(30, 45), null));
        assertEquals(30, s.getCleaningMinutes());
        assertEquals(45, s.getLateOperationMinutes());
        assertEquals("Joe HIS", s.getName());
        assertEquals(12, s.getEmergencyPlaces().size());
    }

    @Test
    void aLessUrgentLevelCannotHaveTheShorterLimit() {
        assertThrows(ApiException.class, () -> rules.save(emergency(10, 60, 30, 120, List.of("Bay 1"))));
        assertEquals(20, rules.save(emergency(10, 20, 30, 120, List.of("Bay 1"))).getLevel3Minutes());
    }

    @Test
    void thePlacesNeedNamesOfTheirOwn() {
        assertThrows(ApiException.class, () -> rules.save(emergency(10, 20, 30, 40, List.of("Bay 1", "bay 1"))));
        assertThrows(ApiException.class, () -> rules.save(emergency(10, 20, 30, 40, List.of(" "))));
        assertEquals(List.of("Bay 1", "Bay 2"), rules.save(emergency(10, 20, 30, 40, List.of(" Bay 1", "", "Bay 2"))).getEmergencyPlaces());
    }

    @Test
    void theHospitalNeedsAName() {
        assertThrows(ApiException.class, () -> rules.save(new HospitalRules.Form(new HospitalRules.Paper(" ", null, null, null, null, null, null, null, null, null, null), null, null, null)));
    }

    @Test
    void everyBloodGroupHasAMinimum() {
        HospitalSettings s = rules.save(new HospitalRules.Form(null, null, null, new HospitalRules.Blood(48, Map.of("O-", 6))));
        assertEquals(48, s.getBloodReserveHours());
        assertEquals(8, s.getBloodMinimum().size());
        assertEquals(6, s.getBloodMinimum().get("O-"));
        assertEquals(0, s.getBloodMinimum().get("AB-"));
    }

    private static HospitalRules.Form emergency(int two, int three, int four, int five, List<String> places) { return new HospitalRules.Form(null, new HospitalRules.Emergency(two, three, four, five, 240, places), null, null); }
}
