package com.joe.his.service.bloodbank;

import com.joe.his.entity.bloodbank.*;
import com.joe.his.service.bloodbank.BloodRules.Component;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.function.Consumer;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/** Which blood fits whom, and who may give some. A mistake here can kill. */
class BloodRulesTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 31);

    private static Set<String> donorsFor(Component c, String patient) { return BloodGroups.ALL.stream().filter(g -> BloodGroups.fits(c, g, patient)).collect(Collectors.toSet()); }

    @Test
    void redCellsFollowTheUsualTable() {
        assertEquals(Set.of("O-"), donorsFor(Component.RED_CELLS, "O-"));
        assertEquals(Set.of("O-", "O+"), donorsFor(Component.RED_CELLS, "O+"));
        assertEquals(Set.of("O-", "A-"), donorsFor(Component.RED_CELLS, "A-"));
        assertEquals(Set.of("O-", "O+", "A-", "A+"), donorsFor(Component.RED_CELLS, "A+"));
        assertEquals(Set.of("O-", "B-"), donorsFor(Component.RED_CELLS, "B-"));
        assertEquals(Set.of("O-", "O+", "B-", "B+"), donorsFor(Component.RED_CELLS, "B+"));
        assertEquals(Set.of("O-", "A-", "B-", "AB-"), donorsFor(Component.RED_CELLS, "AB-"));
        assertEquals(Set.copyOf(BloodGroups.ALL), donorsFor(Component.RED_CELLS, "AB+"));
    }

    @Test
    void plasmaGoesTheOtherWayRound() {
        assertEquals(Set.copyOf(BloodGroups.ALL), donorsFor(Component.PLASMA, "O+"));
        assertEquals(Set.of("A+", "A-", "AB+", "AB-"), donorsFor(Component.PLASMA, "A-"));
        assertEquals(Set.of("AB+", "AB-"), donorsFor(Component.PLASMA, "AB+"));
    }

    @Test
    void wholeBloodNeedsTheSameGroupAndAnUnknownGroupFitsNothing() {
        assertEquals(Set.of("B+"), donorsFor(Component.WHOLE_BLOOD, "B+"));
        for (Component c : Component.values()) {
            assertEquals(Set.of(), donorsFor(c, null));
            assertFalse(BloodGroups.fits(c, null, "AB+"));
            assertFalse(BloodGroups.fits(c, "C+", "AB+"));
        }
    }

    @Test
    void beforeTheGroupIsKnownOnlyOCellsAndAbPlasmaMayGoOut() {
        BloodRequest r = new BloodRequest();
        assertTrue(BloodRequestService.fitsUnknown(Component.RED_CELLS, "O-", r));
        assertFalse(BloodRequestService.fitsUnknown(Component.RED_CELLS, "A-", r));
        assertTrue(BloodRequestService.fitsUnknown(Component.PLASMA, "AB+", r));
        assertFalse(BloodRequestService.fitsUnknown(Component.PLASMA, "O-", r));
        r.setBloodGroup("A+");
        assertTrue(BloodRequestService.fitsUnknown(Component.RED_CELLS, "A-", r));
        assertFalse(BloodRequestService.fitsUnknown(Component.RED_CELLS, "B-", r));
    }

    @Test
    void aHealthyDonorMayGive() { assertTrue(judge("MALE", 30, null, c -> {}).fit()); }

    @Test
    void theLimitsOfAgeWeightAndHaemoglobinHoldExactly() {
        assertTrue(judge("MALE", 18, null, c -> {}).fit());
        assertTrue(judge("MALE", 65, null, c -> {}).fit());
        BloodRules.Verdict young = judge("MALE", 17, null, c -> {});
        assertFalse(young.fit());
        assertEquals(TODAY.plusYears(1), young.from(), "On the 18th birthday");
        assertTrue(judge("MALE", 66, null, c -> {}).never());
        assertTrue(judge("FEMALE", 30, null, c -> c.setWeight(45.0)).fit());
        assertFalse(judge("FEMALE", 30, null, c -> c.setWeight(44.9)).fit());
        assertTrue(judge("FEMALE", 30, null, c -> c.setHaemoglobin(12.5)).fit());
        assertEquals(TODAY.plusDays(90), judge("FEMALE", 30, null, c -> c.setHaemoglobin(12.4)).from());
    }

    @Test
    void menWait90DaysAndWomen120() {
        assertTrue(judge("MALE", 30, TODAY.minusDays(90), c -> {}).fit());
        assertEquals(TODAY.plusDays(1), judge("MALE", 30, TODAY.minusDays(89), c -> {}).from());
        assertFalse(judge("FEMALE", 30, TODAY.minusDays(90), c -> {}).fit());
        assertTrue(judge("FEMALE", 30, TODAY.minusDays(120), c -> {}).fit());
    }

    @Test
    void theAnswersDecideHowLongTheDonorWaits() {
        assertEquals(TODAY.plusDays(365), judge("MALE", 30, null, c -> c.setAnswers(List.of("aspirin", "tattoo"))).from(), "The longest time counts");
        BloodRules.Verdict never = judge("MALE", 30, null, c -> c.setAnswers(List.of("aspirin", "infection")));
        assertTrue(never.never());
        assertNull(never.from());
        assertEquals(2, never.reasons().size());
        BloodRules.Verdict pressure = judge("MALE", 30, null, c -> c.setSystolic(152));
        assertFalse(pressure.fit());
        assertNull(pressure.from(), "The pressure can be fine tomorrow");
        assertEquals(TODAY.plusDays(730), judge("MALE", 30, null, c -> c.setAnswers(List.of("tuberculosis", "dengue"))).from());
        assertTrue(judge("MALE", 30, null, c -> c.setTemperature(37.0)).fit());
        assertFalse(judge("MALE", 30, null, c -> c.setTemperature(37.1)).fit());
    }

    @Test
    void everybodyIsAskedWhatConcernsThem() {
        assertFalse(asked("MALE", 30, true).stream().anyMatch(Set.of("pregnant", "loss", "first")::contains));
        assertTrue(asked("FEMALE", 30, true).containsAll(List.of("ill", "pregnant", "loss", "infection")));
        assertTrue(asked("OTHER", 30, true).contains("pregnant"));
        assertFalse(asked("MALE", 60, true).contains("first"), "The first donation is possible up to 60");
        assertTrue(asked("MALE", 61, true).contains("first"));
        assertFalse(asked("MALE", 61, false).contains("first"), "Has given blood here before");
        assertTrue(judge("MALE", 61, null, c -> c.setAnswers(List.of("first"))).never());
        List<String> all = asked("FEMALE", 61, true);
        assertEquals(all.size(), Set.copyOf(all).size(), "No key stands for two questions");
    }

    private static List<String> asked(String gender, int age, boolean first) { return BloodRules.questionsFor(donor(gender, age), first, TODAY).stream().map(BloodRules.Question::key).toList(); }

    @Test
    void theNextStepOfARequestFollowsFromWhatIsDone() {
        BloodRequest r = new BloodRequest();
        r.setUnits(2);
        assertEquals("SAMPLE", BloodRequestService.step(r, List.of()));
        r.setSampleReceivedAt(TODAY.atTime(9, 0));
        assertEquals("GROUP", BloodRequestService.step(r, List.of()));
        r.setGroupedAt(TODAY.atTime(9, 20));
        assertEquals("MATCH", BloodRequestService.step(r, List.of(unit(BloodMatch.Status.RESERVED), unit(BloodMatch.Status.REFUSED))));
        assertEquals("READY", BloodRequestService.step(r, List.of(unit(BloodMatch.Status.RESERVED), unit(BloodMatch.Status.RESERVED))));
        assertEquals("ISSUED", BloodRequestService.step(r, List.of(unit(BloodMatch.Status.RESERVED), unit(BloodMatch.Status.ISSUED))));
        assertEquals("RUNNING", BloodRequestService.step(r, List.of(unit(BloodMatch.Status.ISSUED), unit(BloodMatch.Status.RUNNING))));
        assertEquals("MATCH", BloodRequestService.step(r, List.of(unit(BloodMatch.Status.GIVEN), unit(BloodMatch.Status.RETURNED))), "The returned unit has to be replaced");
        r.setStatus(BloodRequest.Status.DONE);
        assertEquals("DONE", BloodRequestService.step(r, List.of()));
    }

    @Test
    void theEndOfTheNumberOnTheBagIsEnough() {
        String bag = "DN-20261226-00041-1";
        for (String typed : List.of(bag, "dn-20261226-00041-1", "DN20261226000411", " 041-1", "00041-1", "00411", "0041 1")) assertTrue(BloodRules.isBag(typed, bag), typed);
        for (String typed : List.of("41-1", "00042-1", "041-2", "00000", "-----", "", "DN-20261226-00041")) assertFalse(BloodRules.isBag(typed, bag), typed);
        assertTrue(BloodRules.isBag("7781", "7781"), "A short number of another blood bank, typed completely");
    }

    private static BloodMatch unit(BloodMatch.Status status) {
        BloodMatch m = new BloodMatch();
        m.setStatus(status);
        return m;
    }

    private static BloodRules.Verdict judge(String gender, int age, LocalDate last, Consumer<BloodDonation> change) {
        BloodDonation c = new BloodDonation();
        c.setWeight(62.0);
        c.setHaemoglobin(14.1);
        c.setSystolic(122);
        c.setDiastolic(78);
        c.setPulse(74);
        c.setTemperature(36.7);
        c.setTakenAt(LocalDateTime.of(TODAY, java.time.LocalTime.NOON));
        change.accept(c);
        return BloodRules.judge(donor(gender, age), last, c, TODAY);
    }

    private static BloodDonor donor(String gender, int age) {
        BloodDonor d = new BloodDonor();
        d.setGender(gender);
        d.setDateOfBirth(TODAY.minusYears(age));
        return d;
    }
}
