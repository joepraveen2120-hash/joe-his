package com.joe.his.service;

import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.radiology.DicomConflict;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.DicomConflictRepository;
import com.joe.his.repository.RadiologyOrderRepository;
import com.joe.his.service.DicomStudyLinker.Study;
import com.joe.his.util.ApiException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Images must never reach the wrong patient: when in doubt a study waits in Conflicts. */
class DicomStudyLinkerTest {

    private final RadiologyOrderRepository orders = mock(RadiologyOrderRepository.class);
    private final DicomConflictRepository conflicts = mock(DicomConflictRepository.class);
    private final DicomStudyLinker linker = new DicomStudyLinker(orders, conflicts, mock(Locks.class));
    private final Patient bharath = patient("Bharath", "Mishra");

    @Test
    void rightNumberAndModalityIsLinked() {
        RadiologyOrder open = order(1, "X-Ray", RadiologyOrder.Status.SCHEDULED);
        has(open, order(2, "CT Scan", RadiologyOrder.Status.ORDERED), order(3, "X-Ray", RadiologyOrder.Status.DELIVERED));

        assertSame(open, linker.arrived(study("MRN1", "MISHRA^BHARATH")).orElseThrow());
        assertEquals("1.2.3", open.getStudyInstanceUid());
        assertEquals(RadiologyOrder.Status.IN_PROGRESS, open.getStatus());
        verify(conflicts, never()).save(any());
    }

    @Test
    void anotherNumberWaitsEvenIfTheNameFits() {
        has(order(1, "X-Ray", RadiologyOrder.Status.ORDERED));
        assertEquals("NO_MATCH", waits(study("MRN-NOBODY", "MISHRA^BHARATH")));
        assertEquals("NO_MATCH", waits(study(null, "MISHRA^BHARATH")));
    }

    @Test
    void rightNumberWithAnotherNameWaits() {
        has(order(1, "X-Ray", RadiologyOrder.Status.ORDERED));
        assertEquals("PATIENT_MISMATCH", waits(study("MRN1", "MISHRA^ROHAN")));
    }

    @Test
    void severalOpenOrdersAreNotGuessed() {
        has(order(1, "X-Ray", RadiologyOrder.Status.ORDERED), order(2, "X-Ray", RadiologyOrder.Status.ORDERED));
        assertEquals("SEVERAL_ORDERS", waits(study("MRN1", "MISHRA^BHARATH")));
    }

    @Test
    void deliveredOrdersAndOrdersWithImagesAreNotTaken() {
        RadiologyOrder withImages = order(1, "X-Ray", RadiologyOrder.Status.IN_PROGRESS);
        withImages.setStudyInstanceUid("9.9.9");
        has(withImages, order(2, "X-Ray", RadiologyOrder.Status.DELIVERED));

        assertEquals("NO_MATCH", waits(study("MRN1", "MISHRA^BHARATH")));
        assertEquals("9.9.9", withImages.getStudyInstanceUid());
    }

    @Test
    void sentAgainForAnotherPatientWaits() {
        RadiologyOrder linked = order(1, "X-Ray", RadiologyOrder.Status.IN_PROGRESS);
        when(orders.findByStudyInstanceUidOrderById("1.2.3")).thenReturn(List.of(linked));

        assertSame(linked, linker.arrived(study("MRN1", "MISHRA^BHARATH")).orElseThrow());
        assertEquals("PATIENT_MISMATCH", waits(study("MRN2", "RAO^ANITA")));
    }

    /** Searching orders for "no study number" would find every order without images. */
    @Test
    void entryWithoutStudyNumberIsNotLinked() {
        when(conflicts.findById(7L)).thenReturn(Optional.of(new DicomConflict()));
        when(orders.findById(1L)).thenReturn(Optional.of(order(1, "X-Ray", RadiologyOrder.Status.ORDERED)));

        assertThrows(ApiException.class, () -> linker.linkByHand(7L, 1L, true, "admin"));
        assertThrows(NullPointerException.class, () -> new Study(" ", null, null, "MRN1", "MISHRA^BHARATH", "CR", 1));
        verify(orders, never()).save(any());
    }

    @ParameterizedTest
    @CsvSource({
            "KUMAR^SUNIL,       Sunil,        Kumar",
            "Sunil Kumar,       Sunil,        Kumar",
            "KUMAR^S,           Sunil,        Kumar",
            "KUMAR,             Sunil,        Kumar",
            "KUMAR^SUNIL^^MR,   Sunil,        Kumar",
            "SIDDIQUI^ABDUL,    Abdul Rahman, Siddiqui",
            "CHOWDHURY^NARESH,  Naresh,       Choudhary",
            "DEVI^LAXMI,        Lakshmi,      Devi",
            "GARCIA^JOSE,       José,         García",
            "RAJKUMAR,          Raj,          Kumar",
            "कुमार^सुनील,           सुनील,          कुमार",
            "^^^,               Sunil,        Kumar" })
    void samePerson(String sent, String firstName, String lastName) {
        assertTrue(DicomStudyLinker.nameFits(sent, patient(firstName, lastName)));
    }

    @ParameterizedTest
    @CsvSource({
            "MISHRA^SOMEBODY ELSE, Bharath, Mishra",
            "KUMAR^RAVI,           Sunil,   Kumar",
            "PATEL^MEENA,          Sunil,   Kumar",
            "SHARMA^ROHIT,         Rahul,   Singh",
            "SHARMA^BABY 2,        Baby 1,  Sharma",
            "कुमार^रवि,              सुनील,     कुमार",
            "ANONYMOUS,            Ananya,  Bhat" })
    void anotherPerson(String sent, String firstName, String lastName) {
        assertFalse(DicomStudyLinker.nameFits(sent, patient(firstName, lastName)));
    }

    @ParameterizedTest
    @CsvSource({ "CR, X-Ray", "dx, X-Ray", "CT, CT Scan", "MR, MRI", "US, Ultrasound", "MG, Mammography", "PT, PET Scan", "PT, PET-CT",
            "RF, Fluoroscopy", "NM, Nuclear Medicine", "XA, Angiography", "BMD, DEXA Scan" })
    void scannerCodesFitTheNamesInOrders(String code, String name) {
        assertTrue(DicomStudyLinker.sameModality(name, code));
        assertFalse(DicomStudyLinker.sameModality(name, "OT"));
        assertFalse(DicomStudyLinker.sameModality(null, null));
    }

    private void has(RadiologyOrder... list) {
        when(orders.findByPatientMrnIgnoreCaseOrderByIdDesc("MRN1")).thenReturn(List.of(list));
    }

    /** @return the reason why the study waits */
    private String waits(Study s) {
        clearInvocations(conflicts);
        assertTrue(linker.arrived(s).isEmpty());
        ArgumentCaptor<DicomConflict> saved = ArgumentCaptor.forClass(DicomConflict.class);
        verify(conflicts).save(saved.capture());
        return saved.getValue().getConflictReason();
    }

    private static Study study(String number, String name) { return new Study("1.2.3", "/store/1.2.3", null, number, name, "CR", 2); }

    private RadiologyOrder order(long id, String modality, RadiologyOrder.Status status) {
        RadiologyOrder o = new RadiologyOrder();
        o.setId(id);
        o.setOrderNumber("RAD-" + id);
        o.setProcedure("Test");
        o.setPatient(bharath);
        o.setModality(modality);
        o.setStatus(status);
        return o;
    }

    private static Patient patient(String firstName, String lastName) {
        Patient p = new Patient();
        p.setMrn("MRN1");
        p.setFirstName(firstName);
        p.setLastName(lastName);
        return p;
    }
}
