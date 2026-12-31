package com.joe.his.service.emergency;

import com.joe.his.entity.common.HospitalSettings;
import com.joe.his.entity.emergency.EmergencyVisit;
import com.joe.his.entity.master.Department;
import com.joe.his.util.HisClock;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/** When a patient in the emergency department has waited too long. */
class EmergencyTimesTest {

    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 31, 14, 0);

    private final HospitalSettings limits = new HospitalSettings();
    private final EmergencyVisit visit = new EmergencyVisit();

    private Map<String, Object> timing() {
        AtomicReference<Map<String, Object>> out = new AtomicReference<>();
        HisClock.at(NOW, () -> out.set(EmergencyService.timing(visit, limits)));
        return out.get();
    }

    @Test
    void triageComesFirstThenTheDoctorWithinTheLimitOfTheLevel() {
        visit.setArrivedAt(NOW.minusMinutes(9));
        assertEquals("TRIAGE", visit.getStep());
        assertEquals(false, timing().get("late"));
        visit.setArrivedAt(NOW.minusMinutes(11));
        assertEquals(true, timing().get("late"));

        visit.setLevel(3);
        assertEquals("DOCTOR", visit.getStep());
        assertEquals(NOW.plusMinutes(19), timing().get("dueAt"));
        assertEquals(false, timing().get("late"));
        limits.setLevel3Minutes(10);
        assertEquals(true, timing().get("late"), "The settings decide");
        visit.setLevel(1);
        assertEquals(true, timing().get("late"), "At once means at once");
    }

    @Test
    void afterTheDoctorOnlyTheBedHasATime() {
        visit.setArrivedAt(NOW.minusHours(9));
        visit.setLevel(2);
        visit.setSeenAt(NOW.minusHours(8));
        assertEquals("TREATMENT", visit.getStep());
        assertNull(timing().get("dueAt"));
        visit.setStatus(EmergencyVisit.Status.BED);
        visit.setDecidedAt(NOW.minusHours(5));
        assertEquals(true, timing().get("late"), "More than four hours without a bed");
        visit.setStatus(EmergencyVisit.Status.CLOSED);
        assertEquals("DONE", visit.getStep());
        assertEquals(false, timing().get("late"));
    }

    @Test
    void theStepsOfAPathwayHaveKeysOfTheirOwnAndRiseInTime() {
        for (Pathways.Pathway p : Pathways.ALL) {
            Set<String> keys = new HashSet<>();
            int before = 0;
            for (Pathways.Step s : p.steps()) {
                assertTrue(keys.add(s.key()), p.name() + " has " + s.key() + " twice");
                assertTrue(s.minutes() >= before, p.name() + ": " + s.name() + " is out of order");
                before = s.minutes();
            }
        }
        assertTrue(Pathways.of("NOTHING").isEmpty());
        assertTrue(Pathways.of(null).isEmpty());
    }

    @Test
    void theDepartmentIsFoundByItsName() {
        Department d = new Department();
        assertFalse(EmergencyService.isEmergency(d));
        d.setName("Emergency Medicine");
        assertTrue(EmergencyService.isEmergency(d));
        d.setName("Cardiology");
        assertFalse(EmergencyService.isEmergency(d));
        assertFalse(EmergencyService.isEmergency(null));
    }
}
