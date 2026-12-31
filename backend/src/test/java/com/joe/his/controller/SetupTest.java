package com.joe.his.controller;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.master.Ward;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.BedRepository;
import com.joe.his.repository.DepartmentRepository;
import com.joe.his.repository.WardRepository;
import com.joe.his.util.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Wards and beds with a patient in them are not changed from the set-up, and new beds go on where the ward stopped. */
class SetupTest {

    private final BedRepository beds = mock(BedRepository.class);
    private final WardRepository wards = mock(WardRepository.class);
    private final AdmissionRepository stays = mock(AdmissionRepository.class);
    private final BedController bedList = new BedController(beds, wards, stays);
    private final WardController wardList = new WardController(wards, stays);
    private Ward ward;
    private Bed bed;

    @BeforeEach
    void aWardWithOneBed() {
        ward = ward(1L, "GWM", 8);
        bed = bed("GWM-01", "AVAILABLE");
        bed.setId(7L);
        when(wards.findById(1L)).thenReturn(Optional.of(ward));
        when(beds.findById(7L)).thenReturn(Optional.of(bed));
        when(beds.save(any())).thenAnswer(call -> call.getArgument(0));
        when(wards.save(any())).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void aBedWithAPatientKeepsItsStateAndWard() {
        patientInBed();
        // A form that was opened before the patient came still says that the bed is free
        assertEquals("A patient lies in bed GWM-01. It becomes free when the patient is moved or discharged.", refusal(() -> bedList.update(7L, bed(null, "AVAILABLE"))));
        Bed elsewhere = bed(null, null);
        elsewhere.setWard(ward(2L, "GWF", 8));
        refusal(() -> bedList.update(7L, elsewhere));
        verify(beds, never()).save(any());

        Bed other = bed(null, null);
        other.setRoomNumber("12");
        Bed saved = bedList.update(7L, other).getBody();
        assertEquals("OCCUPIED", saved.getStatus());
        assertEquals("12", saved.getRoomNumber());
        assertEquals("GWM-01", saved.getBedNumber(), "the number of a bed never changes");
    }

    @Test
    void anEmptyBedCanBeClosedButNotFilledByHand() {
        assertEquals("MAINTENANCE", bedList.update(7L, bed(null, "MAINTENANCE")).getBody().getStatus());
        refusal(() -> bedList.update(7L, bed(null, "OCCUPIED")));
        refusal(() -> bedList.create(bed("GWM-02", "OCCUPIED")));
    }

    @Test
    void aBedThatWasLeftOccupiedWithoutAPatientCanBeFreed() {
        bed.setStatus("OCCUPIED");
        assertEquals("AVAILABLE", bedList.update(7L, bed(null, "AVAILABLE")).getBody().getStatus());
    }

    @Test
    void aWardWithPatientsStaysInUse() {
        patientInBed();
        Ward off = ward(null, null, 8);
        off.setStatus("INACTIVE");
        assertEquals("1 patient is in this ward. It can be switched off when it is empty.", refusal(() -> wardList.update(1L, off)));
        when(stays.findInHouse()).thenReturn(List.of());
        Ward saved = wardList.update(1L, off).getBody();
        assertEquals("INACTIVE", saved.getStatus());
        assertEquals("GWM", saved.getWardCode(), "the code never changes");
    }

    @Test
    void theSameCodeOrNumberTwiceIsRefusedWithAReason() {
        DepartmentRepository departments = mock(DepartmentRepository.class);
        when(departments.existsByCode("CARD")).thenReturn(true);
        Department card = new Department();
        card.setCode("CARD");
        assertEquals("Department code already exists", refusal(() -> new DepartmentController(departments).create(card)));
        when(wards.existsByWardCode("GWM")).thenReturn(true);
        assertEquals("Ward code already exists", refusal(() -> wardList.create(ward(null, "GWM", 3))));
        when(beds.existsByWardIdAndBedNumberIgnoreCase(1L, "GWM-01")).thenReturn(true);
        assertEquals("Bed GWM-01 already exists in this ward", refusal(() -> bedList.create(bed("GWM-01", null))));
    }

    @Test
    void newBedsGoOnWhereTheWardStopped() {
        when(beds.findByWardIdOrderById(1L)).thenReturn(Stream.of("GWM-01", "GWM-02", "GWM-05", "B58466").map(n -> bed(n, "AVAILABLE")).toList());
        assertEquals(List.of("GWM-06", "GWM-07", "GWM-08", "GWM-09"), numbersOf(Map.of("bedType", "PRIVATE", "chargePerDay", 1200)));
    }

    @Test
    void aNewWardStartsWithItsOwnLetters() {
        ward.setWardCode("GENB");
        ward.setCapacity(2);
        assertEquals(List.of("GEN-001", "GEN-002"), numbersOf(null));
        when(beds.existsByBedNumberStartingWithAndWardIdNot("GEN-", 1L)).thenReturn(true);
        assertEquals(List.of("GENB-001", "GENB-002"), numbersOf(null), "another ward has beds with GEN");
    }

    private List<String> numbersOf(Map<String, Object> body) {
        clearInvocations(beds);
        bedList.generate(1L, body);
        ArgumentCaptor<Bed> made = ArgumentCaptor.forClass(Bed.class);
        verify(beds, atLeastOnce()).save(made.capture());
        if (body != null) assertTrue(made.getAllValues().stream().allMatch(b -> "PRIVATE".equals(b.getBedType()) && b.getChargePerDay().intValue() == 1200));
        return made.getAllValues().stream().map(Bed::getBedNumber).toList();
    }

    private void patientInBed() {
        bed.setStatus("OCCUPIED");
        Admission stay = new Admission();
        stay.setBed(bed);
        stay.setWard(ward);
        when(stays.findInHouse()).thenReturn(List.of(stay));
    }

    private String refusal(org.junit.jupiter.api.function.Executable what) { return assertThrows(ApiException.class, what).getMessage(); }

    private Ward ward(Long id, String code, int capacity) {
        Ward w = new Ward();
        w.setId(id);
        w.setWardCode(code);
        w.setCapacity(capacity);
        w.setStatus("ACTIVE");
        return w;
    }

    private Bed bed(String number, String status) {
        Bed b = new Bed();
        b.setBedNumber(number);
        b.setWard(ward);
        b.setStatus(status);
        return b;
    }
}
