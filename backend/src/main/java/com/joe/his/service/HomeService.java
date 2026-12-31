package com.joe.his.service;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.bloodbank.BloodRequest;
import com.joe.his.entity.bloodbank.BloodUnit;
import com.joe.his.entity.discharge.DischargeCase;
import com.joe.his.entity.discharge.DischargeClearance;
import com.joe.his.entity.emergency.EmergencyVisit;
import com.joe.his.entity.icu.IcuFlowsheet;
import com.joe.his.entity.icu.IcuStay;
import com.joe.his.entity.insurance.InsuranceCase;
import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.entity.inventory.StockBatch;
import com.joe.his.entity.ipd.MedicationAdministration;
import com.joe.his.entity.lab.LabControl;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.mrd.MrdMovement;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.pharmacy.PharmacyOrder;
import com.joe.his.entity.radiology.RadiologyOrder;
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
import com.joe.his.util.People;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.function.ToIntFunction;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** What the home page and the menu show. Everybody gets only what the pages behind it would show them too. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class HomeService {

    private static final Set<Appointment.Status> CAME = Set.of(Appointment.Status.CHECKED_IN, Appointment.Status.IN_PROGRESS, Appointment.Status.COMPLETED);
    private static final Set<LabOrder.Status> LAB_OPEN = EnumSet.complementOf(EnumSet.of(LabOrder.Status.RELEASED));
    private static final Set<RadiologyOrder.Status> SCAN_OPEN = EnumSet.complementOf(EnumSet.of(RadiologyOrder.Status.DELIVERED));
    private static final Set<String> URGENT = Set.of("STAT", "URGENT", "EMERGENCY");
    /** The rights that also open the list of inpatients. */
    private static final String[] INPATIENTS = {"ADT_VIEW", "IPD_VIEW", "NURSING_VIEW", "ICU_VIEW", "INSURANCE_VIEW"};

    /** How urgent a line of "Needs attention" is. The first ones stand on top. */
    private enum Level { CRITICAL, LATE, TODO }

    private final PermissionGuard perm;
    private final AppointmentRepository appointmentRepo;
    private final AdmissionRepository admissionRepo;
    private final BedRepository bedRepo;
    private final LabOrderRepository labRepo;
    private final RadiologyOrderRepository scanRepo;
    private final DicomConflictRepository unmatchedRepo;
    private final PharmacyOrderRepository pharmacyRepo;
    private final OtSurgeryRequestRepository surgeryRepo;
    private final IcuStayRepository stayRepo;
    private final IcuService icu;
    private final MedicationAdministrationRepository doseRepo;
    private final DischargeCaseRepository dischargeRepo;
    private final DischargeClearanceRepository clearanceRepo;
    private final InsuranceQueryRepository queryRepo;
    private final FollowUpRepository followUpRepo;
    private final MrdMovementRepository movementRepo;
    private final InventoryItemRepository itemRepo;
    private final StockBatchRepository batchRepo;
    private final LabCatalogue catalogue;
    private final QualityControl quality;
    private final EmergencyService emergency;
    private final BloodRequestService bloodRequests;
    private final BloodStockService bloodStock;

    // ── The numbers in the menu ───────────────────────────────────────────────

    /** How much waits on each page this user can open. */
    public Map<String, Long> counts() {
        Map<String, Long> out = new LinkedHashMap<>();
        Doctor me = perm.currentDoctor().orElse(null);
        List<Appointment> today = perm.seesAppointments() ? appointmentRepo.findByAppointmentDateOrderById(HisClock.today()) : List.of();
        if (perm.has("APPOINTMENTS_VIEW")) out.put("appointments", count(today, a -> Set.of(Appointment.Status.BOOKED, Appointment.Status.CHECKED_IN, Appointment.Status.IN_PROGRESS).contains(a.getStatus())));
        if (perm.has("EMERGENCY_VIEW")) out.put("emergency", emergency.present());
        if (perm.has("TRIAGE_VIEW")) out.put("triage", count(today, a -> a.getStatus() == Appointment.Status.CHECKED_IN));
        if (perm.has("OPD_VIEW")) out.put("consultation", count(today, a -> isWaiting(a) && isOf(a.getDoctor(), me)));
        if (perm.has("ADT_VIEW")) out.put("admissions", admissionRepo.countByStatus(Admission.Status.PENDING));
        if (perm.has("ICU_VIEW")) out.put("icu", stayRepo.countByStatus("ACTIVE"));
        if (perm.has("OT_VIEW")) out.put("theatre", surgeryRepo.countByStatusIn(Set.of("PENDING", "SCHEDULED", "IN_PROGRESS")));
        if (perm.has("DISCHARGE_VIEW")) out.put("discharge", dischargeRepo.countByStatus("IN_PROGRESS"));
        if (perm.has("LAB_VIEW")) out.put("lab", labRepo.countOpen());
        if (perm.has("RADIOLOGY_VIEW")) out.put("radiology", scanRepo.countByStatusIn(SCAN_OPEN));
        if (perm.has("PHARMACY_VIEW")) out.put("pharmacy", pharmacyRepo.countByStatusIn(PharmacyOrder.Status.OPEN));
        if (perm.has("BLOODBANK_VIEW")) out.put("bloodBank", bloodRequests.open());
        return out;
    }

    // ── Beds, clinics and the last days ───────────────────────────────────────

    /** Every ward with its beds. The names of the patients only for those who work with inpatients. */
    public List<Map<String, Object>> wards() {
        boolean names = perm.has(INPATIENTS), results = perm.seesLabResults();
        Map<Long, Admission> inBed = admissionRepo.findInHouse().stream().filter(a -> a.getBed() != null).collect(Collectors.toMap(a -> a.getBed().getId(), Function.identity(), (a, b) -> a));
        Set<Long> critical = new HashSet<>();
        if (results) labRepo.findUnacknowledgedCritical().forEach(o -> critical.add(o.getPatient().getId()));
        Map<Long, Long> stays = new HashMap<>();
        if (perm.has("ICU_VIEW")) activeStays().forEach(row -> {
            IcuStay stay = (IcuStay) row.get("stay");
            stays.put(stay.getAdmission().getId(), stay.getId());
            if (!((List<?>) row.get("alerts")).isEmpty()) critical.add(stay.getAdmission().getPatient().getId());
        });
        return bedRepo.findAll().stream().sorted(Comparator.comparing(Bed::getBedNumber)).collect(Collectors.groupingBy(b -> b.getWard().getId(), TreeMap::new, Collectors.toList())).values().stream().map(beds -> {
            Map<String, Object> ward = new LinkedHashMap<>();
            ward.put("ward", beds.get(0).getWard().getWardName());
            ward.put("floor", beds.get(0).getWard().getFloor());
            ward.put("total", beds.size());
            ward.put("occupied", beds.stream().filter(b -> inBed.containsKey(b.getId())).count());
            ward.put("beds", beds.stream().map(b -> {
                Admission a = inBed.get(b.getId());
                Map<String, Object> bed = new LinkedHashMap<>();
                bed.put("number", b.getBedNumber());
                bed.put("status", b.getStatus());
                bed.put("state", a != null ? critical.contains(a.getPatient().getId()) ? "CRITICAL" : "USED" : "AVAILABLE".equals(b.getStatus()) ? "FREE" : "OCCUPIED".equals(b.getStatus()) ? "USED" : "CLOSED");
                if (a != null && names) {
                    bed.put("patient", People.name(a.getPatient()));
                    bed.put("admissionId", a.getId());
                    bed.put("stayId", stays.get(a.getId()));
                }
                return bed;
            }).toList());
            return ward;
        }).toList();
    }

    /** Patients who came to the clinics and patients admitted, day by day. The last day is today, so far. */
    public List<Map<String, Object>> days(int many) {
        LocalDate today = HisClock.today(), first = today.minusDays(many - 1L);
        Map<LocalDate, Long> visits = appointmentRepo.findByDateBetween(first, today).stream().filter(a -> CAME.contains(a.getStatus()))
                .collect(Collectors.groupingBy(Appointment::getAppointmentDate, Collectors.counting()));
        Map<LocalDate, Long> admitted = admissionRepo.findByAdmissionDateBetweenOrderById(first.atStartOfDay(), today.plusDays(1).atStartOfDay()).stream().filter(a -> a.getStatus() != Admission.Status.PENDING)
                .collect(Collectors.groupingBy(a -> a.getAdmissionDate().toLocalDate(), Collectors.counting()));
        return first.datesUntil(today.plusDays(1)).map(day -> Map.<String, Object>of("date", day, "visits", visits.getOrDefault(day, 0L), "admissions", admitted.getOrDefault(day, 0L))).toList();
    }

    /** Today's clinic list in the order of the time. A doctor sees the own patients. */
    public List<Map<String, Object>> clinics() {
        if (!perm.seesAppointments()) return null;
        Doctor me = perm.currentDoctor().orElse(null);
        return appointmentRepo.findByAppointmentDateOrderById(HisClock.today()).stream()
                .filter(a -> a.getStatus() != Appointment.Status.CANCELLED && isOf(a.getDoctor(), me))
                .sorted(Comparator.comparing(Appointment::getAppointmentTime).thenComparing(Appointment::getId))
                .map(a -> facts("id", a.getId(), "time", a.getAppointmentTime(), "status", a.getStatus(), "patient", People.name(a.getPatient()), "patientId", a.getPatient().getId(),
                        "department", a.getDepartment() != null ? a.getDepartment().getName() : a.getDoctor().getDepartment() != null ? a.getDoctor().getDepartment().getName() : null,
                        "doctor", People.name(a.getDoctor()), "reason", a.getReasonForVisit())).toList();
    }

    /** The doctor's own patients in the hospital, the newest first. Nothing for everybody else. */
    public List<Map<String, Object>> myInpatients() {
        Doctor me = perm.currentDoctor().orElse(null);
        if (me == null || !perm.has(INPATIENTS)) return null;
        Map<Long, Long> stays = perm.has("ICU_VIEW") ? stayRepo.findByStatusOrderById("ACTIVE").stream().collect(Collectors.toMap(s -> s.getAdmission().getId(), IcuStay::getId, (a, b) -> a)) : Map.of();
        return admissionRepo.findInHouse().stream().filter(a -> isOf(a.getDoctor(), me))
                .map(a -> facts("admissionId", a.getId(), "stayId", stays.get(a.getId()), "patient", People.name(a.getPatient()), "bed", bed(a), "reason", a.getAdmissionReason(), "since", a.getAdmissionDate())).toList();
    }

    /** Patients who are to be admitted but have no bed yet. */
    public List<Map<String, Object>> bedRequests() {
        if (!perm.has(INPATIENTS)) return null;
        return admissionRepo.findByStatusOrderById(Admission.Status.PENDING).stream()
                .map(a -> facts("id", a.getId(), "patient", People.name(a.getPatient()), "department", a.getDepartment() != null ? a.getDepartment().getName() : null)).toList();
    }

    // ── Needs attention ───────────────────────────────────────────────────────

    /** What this user should look at first. Each line only for those who can do something about it, the most urgent on top. */
    public List<Map<String, Object>> attention() {
        Doctor me = perm.currentDoctor().orElse(null);
        List<Map<String, Object>> out = new ArrayList<>();
        if (perm.seesLabResults()) criticalResults(me, out);
        if (perm.has("RADIOLOGY_EDIT") || me != null && perm.has("RADIOLOGY_VIEW")) criticalScans(me, out);
        if (perm.has("EMERGENCY_VIEW")) emergencies(me, out);
        if (perm.has("ICU_VIEW")) intensiveCare(out);
        if (perm.has("NURSING_VIEW")) lateMedicines(out);
        if (perm.has("TRIAGE_CREATE", "TRIAGE_EDIT") || me != null) clinic(me, out);
        if (perm.has("ADT_VIEW")) beds(out);
        if (perm.has("DISCHARGE_VIEW")) discharges(me, out);
        if (perm.has("INSURANCE_EDIT")) insurerQuestions(out);
        if (perm.has("PHARMACY_EDIT")) waiting("DISPENSE", pharmacyRepo.findByStatusInOrderById(PharmacyOrder.Status.OPEN), PharmacyOrder::getPatient, PharmacyOrder::getCreatedDate, o -> false, out);
        if (perm.has("LAB_EDIT")) laboratory(out);
        if (perm.has("RADIOLOGY_EDIT")) scans(out);
        if (perm.has("BLOODBANK_EDIT")) bloodBank(out);
        if (perm.has("NURSING_EDIT", "APPOINTMENTS_EDIT") && perm.has("DISCHARGE_VIEW")) followUps(out);
        if (perm.has("MRD_EDIT")) files(out);
        if (perm.has("MASTERS_VIEW")) stock(out);
        out.sort(Comparator.comparing(x -> (Level) x.get("level")));
        return out;
    }

    /** Critical results nobody has confirmed. A doctor sees the own patients first. */
    private void criticalResults(Doctor me, List<Map<String, Object>> out) {
        List<LabOrder> orders = labRepo.findUnacknowledgedCritical();
        if (orders.isEmpty()) return;
        Map<Long, Admission> inHouse = admissionRepo.findInHouse().stream().collect(Collectors.toMap(a -> a.getPatient().getId(), Function.identity(), (a, b) -> a));
        Map<Long, Long> stays = perm.has("ICU_VIEW") ? stayRepo.findByStatusOrderById("ACTIVE").stream().collect(Collectors.toMap(s -> s.getAdmission().getPatient().getId(), IcuStay::getId, (a, b) -> a)) : Map.of();
        Predicate<LabOrder> mine = o -> me != null && (isOf(o.getDoctor(), me) || inHouse.containsKey(o.getPatient().getId()) && isOf(inHouse.get(o.getPatient().getId()).getDoctor(), me));
        orders.stream().sorted(Comparator.comparing(mine::test).reversed()).forEach(o -> {
            Admission a = inHouse.get(o.getPatient().getId());
            out.add(entry("LAB_CRITICAL", Level.CRITICAL, "orderId", o.getId(), "test", o.getTestName(), "result", o.getResult(), "unit", o.getUnit(), "range", o.getReferenceRange(), "released", o.getStatus() == LabOrder.Status.RELEASED,
                    "patientId", o.getPatient().getId(), "patient", People.name(o.getPatient()), "bed", bed(a), "stayId", stays.get(o.getPatient().getId()),
                    "at", Stream.of(o.getReleasedAt(), o.getResultEnteredAt(), o.getCreatedDate()).filter(Objects::nonNull).findFirst().orElse(null)));
        });
    }

    /** Patients in the emergency department who wait longer than the rules allow. A doctor of another department sees only the own ones, the desk only who waits for a bed. */
    private void emergencies(Doctor me, List<Map<String, Object>> out) {
        boolean all = me == null || EmergencyService.isEmergency(me.getDepartment());
        emergency.late().forEach((step, late) -> {
            if (!"BED".equals(step) && !perm.has("EMERGENCY_EDIT")) return;
            List<EmergencyVisit> visits = late.stream().filter(v -> all || isOf(v.getDoctor(), me)).toList();
            if (visits.isEmpty()) return;
            boolean serious = "DOCTOR".equals(step) && visits.stream().anyMatch(v -> v.getLevel() <= 2);
            out.add(entry("EMERGENCY_" + step, serious ? Level.CRITICAL : Level.LATE, "count", visits.size(), "patients", visits.stream().map(v -> People.name(v.getPatient())).toList(),
                    "visitId", visits.size() == 1 ? visits.get(0).getId() : null, "at", visits.get(0).getArrivedAt()));
        });
    }

    private List<Map<String, Object>> activeStays() { return icu.worklist().stream().filter(row -> "ACTIVE".equals(((IcuStay) row.get("stay")).getStatus())).toList(); }

    private void intensiveCare(List<Map<String, Object>> out) {
        for (IcuStay s : stayRepo.findByStatusOrderById("REQUESTED"))
            out.add(entry("ICU_REQUEST", "EMERGENCY".equals(s.getPriority()) ? Level.CRITICAL : Level.TODO, "stayId", s.getId(), "patient", People.name(s.getAdmission().getPatient()),
                    "from", s.getRequestedFrom(), "at", s.getRequestedAt()));
        List<Map<String, Object>> active = activeStays(), alarm = active.stream().filter(row -> !((List<?>) row.get("alerts")).isEmpty()).toList(), overdue = active.stream().filter(row -> Boolean.TRUE.equals(row.get("overdue"))).toList();
        if (!alarm.isEmpty()) out.add(entry("ICU_ALARM", Level.CRITICAL, "count", alarm.size(), "patients", stayNames(alarm), "stayId", onlyStay(alarm), "alerts", alarm.get(0).get("alerts")));
        if (!overdue.isEmpty()) out.add(entry("ICU_VITALS", Level.LATE, "count", overdue.size(), "patients", stayNames(overdue), "stayId", onlyStay(overdue),
                "at", overdue.stream().map(row -> (IcuFlowsheet) row.get("vitals")).filter(Objects::nonNull).map(IcuFlowsheet::getRecordedAt).min(Comparator.naturalOrder()).orElse(null)));
    }

    private static List<String> stayNames(List<Map<String, Object>> rows) { return rows.stream().map(row -> People.name(((IcuStay) row.get("stay")).getAdmission().getPatient())).toList(); }

    private static Long onlyStay(List<Map<String, Object>> rows) { return rows.size() == 1 ? ((IcuStay) rows.get(0).get("stay")).getId() : null; }

    /** Doses that should have been given more than half an hour ago. */
    private void lateMedicines(List<Map<String, Object>> out) {
        List<MedicationAdministration> late = doseRepo.findByStatusAndScheduledTimeBeforeOrderById("DUE", HisClock.now().minusMinutes(30)).stream().filter(d -> d.getAdmission().isInHouse()).toList();
        if (late.isEmpty()) return;
        Map<Long, Admission> patients = late.stream().map(MedicationAdministration::getAdmission).collect(Collectors.toMap(Admission::getId, Function.identity(), (a, b) -> a, LinkedHashMap::new));
        out.add(entry("MEDICINES", Level.LATE, "count", late.size(), "patients", patients.values().stream().map(a -> People.name(a.getPatient())).toList(), "admissionId", patients.size() == 1 ? patients.keySet().iterator().next() : null,
                "wards", patients.values().stream().map(a -> a.getWard() != null ? a.getWard().getWardName() : "No ward").distinct().toList(),
                "at", late.stream().map(MedicationAdministration::getScheduledTime).min(Comparator.naturalOrder()).orElseThrow()));
    }

    /** Patients in the waiting room: for the nurse those without vital signs, for a doctor the own ones. */
    private void clinic(Doctor me, List<Map<String, Object>> out) {
        List<Appointment> waiting = appointmentRepo.findByAppointmentDateOrderById(HisClock.today()).stream()
                .filter(a -> me != null ? isWaiting(a) && isOf(a.getDoctor(), me) : a.getStatus() == Appointment.Status.CHECKED_IN)
                .sorted(Comparator.comparing(a -> Objects.requireNonNullElse(a.getArrivalTime(), a.getAppointmentTime()))).toList();
        if (waiting.isEmpty()) return;
        LocalTime since = Objects.requireNonNullElse(waiting.get(0).getArrivalTime(), waiting.get(0).getAppointmentTime());
        out.add(entry(me != null ? "MY_CLINIC" : "TRIAGE", since.isBefore(HisClock.now().toLocalTime().minusMinutes(30)) ? Level.LATE : Level.TODO, "count", waiting.size(),
                "patients", waiting.stream().map(a -> People.name(a.getPatient())).toList(), "at", HisClock.today().atTime(since)));
    }

    private void beds(List<Map<String, Object>> out) {
        List<Admission> pending = admissionRepo.findByStatusOrderById(Admission.Status.PENDING);
        if (!pending.isEmpty()) out.add(entry("BEDS", Level.TODO, "count", pending.size(), "patients", pending.stream().map(a -> People.name(a.getPatient())).toList()));
    }

    /** Summaries the doctor still has to approve, and departments that have not cleared a patient who is to go home. */
    private void discharges(Doctor me, List<Map<String, Object>> out) {
        List<DischargeCase> running = dischargeRepo.findByStatusOrderById("IN_PROGRESS");
        if (running.isEmpty()) return;
        if (perm.has("DISCHARGE_EDIT"))
            running.stream().filter(c -> c.getSummaryApprovedAt() == null && isOf(c.getAdmission().getDoctor(), me)).forEach(c -> out.add(leaving("SUMMARY", c)));
        Map<Long, List<String>> open = clearanceRepo.findByDischargeCaseIdInOrderById(running.stream().map(DischargeCase::getId).toList()).stream()
                .filter(x -> "PENDING".equals(x.getStatus()) && perm.has(("DIETARY".equals(x.getDepartment()) ? "NURSING" : x.getDepartment()) + "_EDIT"))
                .collect(Collectors.groupingBy(x -> x.getDischargeCase().getId(), Collectors.mapping(DischargeClearance::getDepartment, Collectors.toList())));
        running.stream().filter(c -> open.containsKey(c.getId())).forEach(c -> {
            Map<String, Object> line = leaving("CLEARANCE", c);
            line.put("departments", open.get(c.getId()));
            out.add(line);
        });
    }

    private static Map<String, Object> leaving(String kind, DischargeCase c) {
        return entry(kind, c.getPlannedAt() != null && c.getPlannedAt().isBefore(HisClock.now()) ? Level.LATE : Level.TODO, "caseId", c.getId(), "patient", People.name(c.getAdmission().getPatient()),
                "bed", bed(c.getAdmission()), "at", c.getPlannedAt());
    }

    private void insurerQuestions(List<Map<String, Object>> out) {
        queryRepo.findByStatusOrderById("OPEN").forEach(q -> {
            InsuranceCase c = q.getInsuranceCase();
            out.add(entry("INSURER_ASKS", q.getDueBy() != null && q.getDueBy().isBefore(HisClock.now()) ? Level.LATE : Level.TODO, "caseId", c.getId(), "patient", People.name(c.getAdmission().getPatient()),
                    "payer", c.getPayer() != null ? c.getPayer().getPayerName() : null, "question", q.getQueryText(), "at", q.getDueBy()));
        });
    }

    /** Critical findings on scans that no doctor was told yet: for the radiology, and for the doctor who asked for the scan. */
    private void criticalScans(Doctor me, List<Map<String, Object>> out) {
        boolean all = perm.has("RADIOLOGY_EDIT");
        scanRepo.findByCriticalFindingNotNullAndCriticalToldAtIsNullOrderById().stream()
                .filter(o -> all || isOf(o.getReferringDoctor(), me) || isOf(o.getRadiologist(), me))
                .forEach(o -> out.add(entry("SCAN_CRITICAL", Level.CRITICAL, "scanId", o.getId(), "finding", o.getCriticalFinding(), "patient", People.name(o.getPatient()), "at", o.getModifiedDate())));
    }

    /** Urgent tests that are not finished, analysers that measure wrong, and controls that were not measured today. */
    private void laboratory(List<Map<String, Object>> out) {
        ToIntFunction<LabOrder> limit = catalogue.minutes();
        waiting("LAB_URGENT", labRepo.findByStatusInOrderByIdDesc(List.copyOf(LAB_OPEN)).stream().filter(o -> urgent(o.getPriority())).toList(),
                LabOrder::getPatient, LabOrder::getCreatedDate, o -> o.getCreatedDate().isBefore(HisClock.now().minusMinutes(limit.applyAsInt(o))), out);
        Map<QualityControl.State, List<LabControl>> controls = quality.open();
        List<LabControl> stopped = Stream.of(QualityControl.State.STOPPED, QualityControl.State.REPEAT).flatMap(s -> controls.getOrDefault(s, List.of()).stream()).toList(), due = controls.getOrDefault(QualityControl.State.DUE, List.of());
        if (!stopped.isEmpty()) out.add(entry("CONTROL_REJECTED", Level.LATE, "count", stopped.size(), "values", analytes(stopped), "controlId", stopped.get(0).getId()));
        if (!due.isEmpty()) out.add(entry("CONTROL_DUE", Level.TODO, "count", due.size(), "values", analytes(due), "controlId", due.get(0).getId()));
    }

    private static List<String> analytes(List<LabControl> controls) { return controls.stream().map(LabControl::getAnalyte).distinct().toList(); }

    private void scans(List<Map<String, Object>> out) {
        waiting("SCAN_URGENT", scanRepo.findByStatusInOrderById(Set.of(RadiologyOrder.Status.ORDERED, RadiologyOrder.Status.SCHEDULED, RadiologyOrder.Status.IN_PROGRESS)).stream().filter(o -> urgent(o.getPriority())).toList(),
                RadiologyOrder::getPatient, RadiologyOrder::getCreatedDate, o -> o.getCreatedDate().isBefore(HisClock.now().minusHours(1)), out);
        long unmatched = unmatchedRepo.countByStatus("PENDING");
        if (unmatched > 0) out.add(entry("SCAN_UNMATCHED", Level.TODO, "count", unmatched));
    }

    private void bloodBank(List<Map<String, Object>> out) {
        List<BloodRequest> pressing = bloodRequests.pressing();
        if (!pressing.isEmpty()) out.add(entry("BLOOD_REQUESTS", pressing.stream().anyMatch(r -> "EMERGENCY".equals(r.getUrgency())) ? Level.CRITICAL : pressing.stream().anyMatch(r -> r.getNeededAt().isBefore(HisClock.now())) ? Level.LATE : Level.TODO,
                "count", pressing.size(), "patients", pressing.stream().map(r -> People.name(r.getPatient())).distinct().toList(), "requestId", pressing.size() == 1 ? pressing.get(0).getId() : null, "at", pressing.get(0).getNeededAt()));
        List<String> low = bloodStock.low();
        if (!low.isEmpty()) out.add(entry("BLOOD_LOW", Level.TODO, "count", low.size(), "values", low));
        List<BloodUnit> ending = bloodStock.ending();
        if (!ending.isEmpty()) out.add(entry("BLOOD_EXPIRY", ending.get(0).getExpiresAt().isBefore(HisClock.now()) ? Level.LATE : Level.TODO, "count", ending.size(), "at", ending.get(0).getExpiresAt()));
    }

    private void followUps(List<Map<String, Object>> out) {
        LocalDate today = HisClock.today();
        long due = followUpRepo.countByStatusAndDueDateLessThanEqual("PENDING", today), late = followUpRepo.countByStatusAndDueDateLessThanEqual("PENDING", today.minusDays(1));
        if (due > 0) out.add(entry("FOLLOW_UPS", late > 0 ? Level.LATE : Level.TODO, "count", due, "late", late));
    }

    private void files(List<Map<String, Object>> out) {
        List<MrdMovement> late = movementRepo.findByReturnedAtIsNullOrderById().stream().filter(m -> m.getDueBack() != null && m.getDueBack().isBefore(HisClock.today())).toList();
        if (!late.isEmpty()) out.add(entry("FILES", Level.LATE, "count", late.size(), "fileId", late.size() == 1 ? late.get(0).getFile().getId() : null, "holders", late.stream().map(MrdMovement::getIssuedTo).distinct().toList()));
    }

    private void stock(List<Map<String, Object>> out) {
        List<InventoryItem> low = itemRepo.findReorderItems();
        if (!low.isEmpty()) out.add(entry("REORDER", Level.TODO, "count", low.size(), "items", low.stream().map(InventoryItem::getItemName).toList()));
        List<StockBatch> old = batchRepo.findExpiringBefore(HisClock.today().plusDays(30)).stream().filter(b -> b.getQuantityAvailable() != null && b.getQuantityAvailable() > 0).toList();
        if (!old.isEmpty()) out.add(entry("EXPIRY", old.stream().anyMatch(b -> b.getExpiryDate().isBefore(HisClock.today())) ? Level.LATE : Level.TODO, "count", old.size(),
                "items", old.stream().sorted(Comparator.comparing(StockBatch::getExpiryDate)).map(b -> b.getItem().getItemName()).distinct().toList()));
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /** One line for all orders that wait in a department, with the oldest of them. */
    private static <T> void waiting(String kind, List<T> orders, Function<T, Patient> patient, Function<T, LocalDateTime> ordered, Predicate<T> late, List<Map<String, Object>> out) {
        if (orders.isEmpty()) return;
        List<T> lateFirst = orders.stream().sorted(Comparator.comparing((T o) -> !late.test(o)).thenComparing(ordered)).toList();
        out.add(entry(kind, late.test(lateFirst.get(0)) ? Level.LATE : Level.TODO, "count", orders.size(), "patients", lateFirst.stream().map(o -> People.name(patient.apply(o))).distinct().toList(),
                "at", ordered.apply(lateFirst.get(0))));
    }

    private static boolean urgent(String priority) { return priority != null && URGENT.contains(priority.toUpperCase(Locale.ROOT)); }

    /** Has arrived and was not seen to the end yet. */
    private static boolean isWaiting(Appointment a) { return a.getStatus() == Appointment.Status.CHECKED_IN || a.getStatus() == Appointment.Status.IN_PROGRESS; }

    /** True for everybody who is not a doctor: they work for all of them. */
    private static boolean isOf(Doctor doctor, Doctor me) { return me == null || doctor != null && doctor.getId().equals(me.getId()); }

    private static String bed(Admission a) { return a != null && a.getBed() != null ? a.getBed().getBedNumber() : null; }

    private static <T> long count(List<T> list, Predicate<T> which) { return list.stream().filter(which).count(); }

    private static Map<String, Object> entry(String kind, Level level, Object... facts) {
        Map<String, Object> line = new LinkedHashMap<>();
        line.put("kind", kind);
        line.put("level", level);
        line.putAll(facts(facts));
        return line;
    }

    private static Map<String, Object> facts(Object... pairs) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) out.put((String) pairs[i], pairs[i + 1]);
        return out;
    }
}
