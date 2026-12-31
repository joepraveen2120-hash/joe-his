package com.joe.his.service;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.discharge.DischargeCase;
import com.joe.his.entity.discharge.DischargeClearance;
import com.joe.his.entity.emergency.EmergencyVisit;
import com.joe.his.entity.ipd.MedicationAdministration;
import com.joe.his.entity.lab.LabControl;
import com.joe.his.entity.lab.LabLimits;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.master.Ward;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.*;
import com.joe.his.repository.discharge.DischargeCaseRepository;
import com.joe.his.repository.discharge.DischargeClearanceRepository;
import com.joe.his.repository.followup.FollowUpRepository;
import com.joe.his.repository.icu.IcuStayRepository;
import com.joe.his.repository.insurance.InsuranceQueryRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import com.joe.his.repository.ipd.MedicationAdministrationRepository;
import com.joe.his.repository.mrd.MrdMovementRepository;
import com.joe.his.repository.ot.OtSurgeryRequestRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.bloodbank.BloodRequestService;
import com.joe.his.service.bloodbank.BloodStockService;
import com.joe.his.service.emergency.EmergencyService;
import com.joe.his.service.icu.IcuService;
import com.joe.his.service.lab.LabCatalogue;
import com.joe.his.service.lab.QualityControl;
import com.joe.his.util.HisClock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;
import java.util.function.Supplier;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/** The home page shows each user what concerns them, and nothing that the pages behind it would hide. */
class HomeServiceTest {

    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 30, 10, 20);

    private final Set<String> rights = new HashSet<>();
    private Doctor me;
    private final PermissionGuard perm = new PermissionGuard(null, null) {
        @Override public boolean has(String... anyOf) { return Arrays.stream(anyOf).anyMatch(rights::contains); }
        @Override public boolean isRole(AppUser.Role... roles) { return false; }
        @Override public Optional<Doctor> currentDoctor() { return Optional.ofNullable(me); }
    };

    private final AppointmentRepository appointments = mock(AppointmentRepository.class);
    private final AdmissionRepository admissions = mock(AdmissionRepository.class);
    private final BedRepository beds = mock(BedRepository.class);
    private final LabOrderRepository labs = mock(LabOrderRepository.class);
    private final MedicationAdministrationRepository doses = mock(MedicationAdministrationRepository.class);
    private final DischargeCaseRepository discharges = mock(DischargeCaseRepository.class);
    private final DischargeClearanceRepository clearances = mock(DischargeClearanceRepository.class);
    private final LabCatalogue catalogue = mock(LabCatalogue.class);
    private final QualityControl quality = mock(QualityControl.class);
    private final EmergencyService emergency = mock(EmergencyService.class);
    private final BloodRequestService bloodRequests = mock(BloodRequestService.class);
    private final BloodStockService bloodStock = mock(BloodStockService.class);
    private final HomeService home = new HomeService(perm, appointments, admissions, beds, labs, mock(RadiologyOrderRepository.class), mock(DicomConflictRepository.class), mock(PharmacyOrderRepository.class),
            mock(OtSurgeryRequestRepository.class), mock(IcuStayRepository.class), mock(IcuService.class), doses, discharges, clearances, mock(InsuranceQueryRepository.class),
            mock(FollowUpRepository.class), mock(MrdMovementRepository.class), mock(InventoryItemRepository.class), mock(StockBatchRepository.class), catalogue, quality, emergency, bloodRequests, bloodStock);

    private final Doctor bose = doctor(1L, "Bose"), rao = doctor(2L, "Rao");
    private final Admission reddy = admission(1L, "Reddy", "ICU-03", bose), kurian = admission(2L, "Kurian", "PVT-03", rao);

    @BeforeEach
    void twoPatientsInBed() {
        when(admissions.findInHouse()).thenReturn(List.of(reddy, kurian));
        Bed free = bed(9L, "PVT-04", "AVAILABLE", kurian.getWard()), dirty = bed(10L, "PVT-05", "MAINTENANCE", kurian.getWard());
        when(beds.findAll()).thenReturn(List.of(reddy.getBed(), kurian.getBed(), free, dirty));
    }

    @Test
    void theMenuCountsOnlyPagesTheUserCanOpen() {
        when(admissions.countByStatus(Admission.Status.PENDING)).thenReturn(2L);
        when(labs.countOpen()).thenReturn(12L);
        rights.add("ADT_VIEW");
        assertEquals(Map.of("admissions", 2L), now(home::counts));
        rights.add("LAB_VIEW");
        assertEquals(Map.of("admissions", 2L, "lab", 12L), now(home::counts));
    }

    @Test
    void aDoctorsNumberIsTheOwnWaitingRoom() {
        rights.add("OPD_VIEW");
        when(appointments.findByAppointmentDateOrderById(NOW.toLocalDate())).thenReturn(List.of(visit(bose, Appointment.Status.CHECKED_IN, "09:40"), visit(bose, Appointment.Status.COMPLETED, "09:00"), visit(rao, Appointment.Status.IN_PROGRESS, "09:10")));
        assertEquals(2L, now(home::counts).get("consultation"));
        me = bose;
        assertEquals(1L, now(home::counts).get("consultation"));
        Map<String, Object> line = now(home::attention).get(0);
        assertEquals("MY_CLINIC", line.get("kind"));
        assertEquals("LATE", String.valueOf(line.get("level")), "40 minutes are too long");
    }

    @Test
    void criticalResultsComeFirstAndOnlyToThoseWhoMaySeeResults() {
        LabOrder other = critical(kurian), own = critical(reddy);
        when(labs.findUnacknowledgedCritical()).thenReturn(List.of(other, own));
        when(admissions.findByStatusOrderById(Admission.Status.PENDING)).thenReturn(List.of(admission(3L, "Chawla", null, rao)));
        rights.add("ADT_VIEW");
        assertEquals(List.of("BEDS"), kinds(), "The front desk sees no results");
        rights.add("LAB_VIEW");
        assertEquals(List.of("LAB_CRITICAL", "LAB_CRITICAL", "BEDS"), kinds());
        me = bose;
        assertEquals("Test Reddy", now(home::attention).get(0).get("patient"), "The doctor's own patient stands first");
    }

    @Test
    void aBedIsRedOnlyForThoseWhoMayKnowWhy() {
        LabOrder result = critical(kurian);
        when(labs.findUnacknowledgedCritical()).thenReturn(List.of(result));
        assertEquals(List.of("USED", "FREE", "CLOSED"), beds("state"));
        assertEquals(Arrays.asList(null, null, null), beds("patient"), "No names without a right to the inpatients");
        rights.addAll(Set.of("LAB_VIEW", "IPD_VIEW"));
        assertEquals(List.of("CRITICAL", "FREE", "CLOSED"), beds("state"));
        assertEquals(Arrays.asList("Test Kurian", null, null), beds("patient"));
    }

    @Test
    void lateMedicinesAreOneLineForTheWards() {
        rights.add("NURSING_VIEW");
        when(doses.findByStatusAndScheduledTimeBeforeOrderById(eq("DUE"), eq(NOW.minusMinutes(30)))).thenReturn(List.of(dose(reddy, "09:00"), dose(reddy, "09:30"), dose(kurian, "08:00")));
        Map<String, Object> line = now(home::attention).get(0);
        assertEquals(3, line.get("count"));
        assertEquals(List.of("Test Reddy", "Test Kurian"), line.get("patients"));
        assertEquals(NOW.withHour(8).withMinute(0), line.get("at"));
        kurian.setStatus(Admission.Status.DISCHARGED);
        assertEquals(1L, now(home::attention).get(0).get("admissionId"), "One patient left: the line leads to them");
    }

    @Test
    void aDischargeAsksTheDoctorForTheSummaryAndEachDepartmentForItsClearance() {
        DischargeCase leaving = DischargeCase.builder().id(5L).admission(reddy).plannedAt(NOW.plusHours(2)).build();
        when(discharges.findByStatusOrderById("IN_PROGRESS")).thenReturn(List.of(leaving));
        when(clearances.findByDischargeCaseIdInOrderById(any())).thenReturn(List.of(clearance(leaving, "PHARMACY"), clearance(leaving, "BILLING"), clearance(leaving, "DIETARY")));
        rights.add("DISCHARGE_VIEW");
        assertEquals(List.of(), kinds());
        rights.add("PHARMACY_EDIT");
        assertEquals(List.of("PHARMACY"), now(home::attention).get(0).get("departments"));
        rights.clear();
        rights.addAll(Set.of("DISCHARGE_VIEW", "DISCHARGE_EDIT"));
        me = rao;
        assertEquals(List.of(), kinds(), "Another doctor's patient");
        me = bose;
        assertEquals(List.of("SUMMARY"), kinds());
        leaving.setSummaryApprovedAt(NOW);
        assertEquals(List.of(), kinds());
    }

    @Test
    void theLaboratorySeesUrgentTestsByItsOwnLimitsAndControlsThatNeedSomebody() {
        LabOrder urgent = LabOrder.builder().id(20L).patient(kurian.getPatient()).priority("URGENT").testName("CRP").status(LabOrder.Status.RECEIVED).build();
        urgent.setCreatedDate(NOW.minusHours(2));
        when(labs.findByStatusInOrderByIdDesc(any())).thenReturn(List.of(urgent));
        int[] limit = {240};
        when(catalogue.minutes()).thenReturn(o -> "Sputum Culture".equals(o.getTestName()) ? 4320 : limit[0]);
        when(quality.open()).thenReturn(Map.of());
        rights.add("LAB_VIEW");
        assertEquals(List.of(), kinds(), "Only for those who do the tests");
        rights.add("LAB_EDIT");
        assertEquals("TODO", String.valueOf(now(home::attention).get(0).get("level")), "An urgent test has four hours");
        limit[0] = 90;
        assertEquals("LATE", String.valueOf(now(home::attention).get(0).get("level")));

        LabOrder culture = LabOrder.builder().id(21L).patient(reddy.getPatient()).priority("URGENT").testName("Sputum Culture").status(LabOrder.Status.RECEIVED).build();
        culture.setCreatedDate(NOW.minusDays(2));
        when(labs.findByStatusInOrderByIdDesc(any())).thenReturn(List.of(culture));
        assertEquals("TODO", String.valueOf(now(home::attention).get(0).get("level")), "A culture has three days");
        when(labs.findByStatusInOrderByIdDesc(any())).thenReturn(List.of(culture, urgent));
        Map<String, Object> both = now(home::attention).get(0);
        assertEquals("LATE", String.valueOf(both.get("level")));
        assertEquals(NOW.minusHours(2), both.get("at"), "What is late comes before what is only older");

        when(quality.open()).thenReturn(Map.of(QualityControl.State.STOPPED, List.of(control(7L, "Sodium")), QualityControl.State.REPEAT, List.of(control(8L, "Glucose")), QualityControl.State.DUE, List.of(control(9L, "TSH"), control(10L, "TSH"))));
        assertEquals(List.of("LAB_URGENT", "CONTROL_REJECTED", "CONTROL_DUE"), kinds());
        Map<String, Object> rejected = now(home::attention).get(1), due = now(home::attention).get(2);
        assertEquals(List.of("Sodium", "Glucose"), rejected.get("values"));
        assertEquals(7L, rejected.get("controlId"));
        assertEquals(2, due.get("count"));
        assertEquals(List.of("TSH"), due.get("values"));
    }

    @Test
    void whoWaitsTooLongInTheEmergencyIsSeenByThoseWhoCanHelp() {
        EmergencyVisit chestPain = emergency(31L, reddy, 2, null), sprain = emergency(32L, kurian, 4, rao);
        when(emergency.late()).thenReturn(Map.of("DOCTOR", List.of(chestPain, sprain)));
        assertEquals(List.of(), kinds());
        rights.add("EMERGENCY_VIEW");
        assertEquals(List.of(), kinds(), "The desk cannot help a patient who waits for a doctor");
        rights.add("EMERGENCY_EDIT");
        Map<String, Object> line = now(home::attention).get(0);
        assertEquals("EMERGENCY_DOCTOR", line.get("kind"));
        assertEquals("CRITICAL", String.valueOf(line.get("level")), "One of them is very urgent");
        assertEquals(2, line.get("count"));
        me = rao;
        line = now(home::attention).get(0);
        assertEquals(List.of("Test Kurian"), line.get("patients"), "A doctor of a ward sees the own patient only");
        assertEquals("LATE", String.valueOf(line.get("level")));
        assertEquals(32L, line.get("visitId"));
        me = bose;
        assertEquals(List.of(), kinds());
        Department emergencies = new Department();
        emergencies.setName("Emergency Medicine");
        me.setDepartment(emergencies);
        assertEquals(2, now(home::attention).get(0).get("count"), "The doctors of the department see all of them");

        rights.remove("EMERGENCY_EDIT");
        me = null;
        when(emergency.late()).thenReturn(Map.of("BED", List.of(chestPain)));
        assertEquals(List.of("EMERGENCY_BED"), kinds(), "The desk can look for a bed");
    }

    private static EmergencyVisit emergency(Long id, Admission a, int level, Doctor doctor) {
        EmergencyVisit v = new EmergencyVisit();
        v.setId(id);
        v.setPatient(a.getPatient());
        v.setLevel(level);
        v.setDoctor(doctor);
        v.setArrivedAt(NOW.minusHours(2));
        return v;
    }

    private static LabControl control(Long id, String analyte) {
        LabControl c = new LabControl();
        c.setId(id);
        c.setAnalyte(analyte);
        return c;
    }

    @Test
    void theDaysHaveNoGaps() {
        when(appointments.findByDateBetween(any(), any())).thenReturn(List.of(visit(bose, Appointment.Status.COMPLETED, "09:00"), visit(bose, Appointment.Status.BOOKED, "11:00"), visit(bose, Appointment.Status.CANCELLED, "11:00")));
        List<Map<String, Object>> days = now(() -> home.days(14));
        assertEquals(14, days.size());
        assertEquals(LocalDate.of(2026, 12, 17), days.get(0).get("date"));
        assertEquals(0L, days.get(0).get("visits"));
        assertEquals(1L, days.get(13).get("visits"), "Only who came");
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private static <T> T now(Supplier<T> what) {
        List<T> out = new ArrayList<>();
        HisClock.at(NOW, () -> out.add(what.get()));
        return out.get(0);
    }

    private List<String> kinds() { return now(home::attention).stream().map(x -> (String) x.get("kind")).toList(); }

    /** One fact about each bed of the private ward. */
    @SuppressWarnings("unchecked")
    private List<Object> beds(String fact) {
        List<Object> out = new ArrayList<>();
        ((List<Map<String, Object>>) now(home::wards).get(1).get("beds")).forEach(b -> out.add(b.get(fact)));
        return out;
    }

    private static Doctor doctor(Long id, String name) {
        Doctor d = new Doctor();
        d.setId(id);
        d.setFirstName("Test");
        d.setLastName(name);
        return d;
    }

    private static Bed bed(Long id, String number, String status, Ward ward) {
        Bed b = new Bed();
        b.setId(id);
        b.setBedNumber(number);
        b.setStatus(status);
        b.setWard(ward);
        return b;
    }

    private static Admission admission(Long id, String name, String bed, Doctor doctor) {
        Patient p = new Patient();
        p.setId(100 + id);
        p.setFirstName("Test");
        p.setLastName(name);
        Ward w = new Ward();
        w.setId(id);
        w.setWardName("Ward " + id);
        Admission a = new Admission();
        a.setId(id);
        a.setPatient(p);
        a.setDoctor(doctor);
        a.setWard(w);
        a.setStatus(Admission.Status.ADMITTED);
        if (bed != null) a.setBed(bed(id, bed, "OCCUPIED", w));
        return a;
    }

    private static LabOrder critical(Admission a) {
        LabOrder o = new LabOrder();
        o.setPatient(a.getPatient());
        o.setTestName("Potassium");
        o.setResult("6.1");
        o.setStatus(LabOrder.Status.RELEASED);
        o.setReleasedAt(NOW.minusMinutes(12));
        return o;
    }

    private static MedicationAdministration dose(Admission a, String time) {
        return MedicationAdministration.builder().admission(a).scheduledTime(NOW.toLocalDate().atTime(LocalTime.parse(time))).build();
    }

    private static Appointment visit(Doctor doctor, Appointment.Status status, String time) {
        Appointment a = new Appointment();
        a.setPatient(admission(7L, "Visitor", null, doctor).getPatient());
        a.setDoctor(doctor);
        a.setStatus(status);
        a.setAppointmentDate(NOW.toLocalDate());
        a.setAppointmentTime(LocalTime.parse(time));
        return a;
    }

    private static DischargeClearance clearance(DischargeCase c, String department) { return DischargeClearance.builder().dischargeCase(c).department(department).status("PENDING").build(); }
}
