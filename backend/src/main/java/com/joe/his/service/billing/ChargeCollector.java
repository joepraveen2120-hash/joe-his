package com.joe.his.service.billing;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.bloodbank.BloodMatch;
import com.joe.his.entity.clinical.Referral;
import com.joe.his.entity.emergency.EmergencyTreatment;
import com.joe.his.entity.emergency.EmergencyVisit;
import com.joe.his.entity.icu.*;
import com.joe.his.entity.ipd.DoctorRound;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.master.*;
import com.joe.his.entity.ot.OtBilling;
import com.joe.his.entity.ot.OtProcedure;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.pharmacy.PharmacyOrder;
import com.joe.his.entity.pharmacy.PharmacyOrderItem;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.*;
import com.joe.his.repository.bloodbank.BloodMatchRepository;
import com.joe.his.repository.clinical.ReferralRepository;
import com.joe.his.repository.emergency.EmergencyTreatmentRepository;
import com.joe.his.repository.emergency.EmergencyVisitRepository;
import com.joe.his.repository.icu.*;
import com.joe.his.repository.ipd.DoctorRoundRepository;
import com.joe.his.repository.nursing.NursingProcedureRepository;
import com.joe.his.repository.ot.OtBillingRepository;
import com.joe.his.repository.ot.OtProcedureRepository;
import com.joe.his.service.bloodbank.BloodRules;
import com.joe.his.util.HisClock;
import com.joe.his.util.People;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Predicate;

/**
 * Finds everything billable that the clinical modules recorded for a visit.
 * It only reads; BillingService decides what goes on which bill.
 */
@Component
@RequiredArgsConstructor
public class ChargeCollector {

    /** ICU devices whose insertion is charged as a procedure, with the service name that holds the price. */
    private static final Map<String, String> DEVICE_SERVICES = Map.of(
            "CENTRAL_LINE", "Central Line Insertion",
            "ARTERIAL_LINE", "Arterial Line Insertion",
            "ENDOTRACHEAL_TUBE", "Endotracheal Intubation",
            "TRACHEOSTOMY", "Tracheostomy",
            "CHEST_DRAIN", "Chest Drain Insertion",
            "DIALYSIS_CATHETER", "Dialysis Catheter Insertion");

    /** A walk-in bill (no appointment) picks up unbilled orders this far back. */
    private static final int WALK_IN_DAYS = 30;

    private final ServiceRepository serviceRepo;
    private final RadiologyProcedureRepository radiologyProcedureRepo;
    private final AdmissionRepository admissionRepo;
    private final AppointmentRepository appointmentRepo;
    private final LabOrderRepository labRepo;
    private final RadiologyOrderRepository radiologyRepo;
    private final PharmacyOrderRepository pharmacyRepo;
    private final DoctorRoundRepository roundRepo;
    private final ReferralRepository referralRepo;
    private final OtBillingRepository otBillingRepo;
    private final OtProcedureRepository otProcedureRepo;
    private final NursingProcedureRepository nursingProcedureRepo;
    private final IcuStayRepository icuStayRepo;
    private final IcuVentilationRepository ventilationRepo;
    private final IcuDeviceRepository deviceRepo;
    private final IcuAbgRepository abgRepo;
    private final IcuRoundRepository icuRoundRepo;
    private final EmergencyVisitRepository emergencyRepo;
    private final EmergencyTreatmentRepository treatmentRepo;
    private final BloodMatchRepository bloodRepo;

    public PriceList priceList() {
        return new PriceList(serviceRepo.findAll(), radiologyProcedureRepo.findAll());
    }

    public List<Charge> collect(Bill bill, PriceList prices) {
        return bill.getAdmission() != null
                ? forAdmission(bill.getAdmission(), prices)
                : forOutpatient(bill.getPatient(), bill.getAppointment(), prices);
    }

    // ── Inpatient ─────────────────────────────────────────────────────────────

    /** A stay that began in the emergency department includes what was done there. */
    public List<Charge> forAdmission(Admission a, PriceList prices) {
        LocalDateTime from = begin(a);
        LocalDateTime to = a.getDischargeDate() != null ? a.getDischargeDate() : HisClock.now();
        String dept = deptName(a.getDepartment());

        List<Charge> out = new ArrayList<>(beds(a));
        visits(a, dept, out);
        emergencyRepo.findByAdmissionIdOrderByIdDesc(a.getId()).forEach(v -> emergency(v, prices, out));
        orders(a.getPatient(), t -> !t.isBefore(from) && !t.isAfter(to), prices, dept, out);
        referrals(referralRepo.findByAdmissionIdOrderByIdDesc(a.getId()), out);
        theatre(a, dept, out);
        icu(a, prices, out);
        nursingProcedureRepo.findByAdmissionIdOrderByProcedureDateTimeDescIdDesc(a.getId()).stream()
                .filter(p -> "COMPLETED".equals(p.getProcedureStatus()))
                .forEach(p -> prices.service(p.getProcedureName()).ifPresent(s ->
                        out.add(fromService(s, "NURSING", String.valueOf(p.getId()), dept, dayOf(p.getProcedureDateTime(), from)))));
        return out;
    }

    /**
     * One charge per night, at the rate of the bed the patient is in at midnight, and at least one per stay.
     * A past night is final. Tonight's stays provisional so a transfer before midnight changes its rate.
     */
    public List<Charge> beds(Admission a) {
        LocalDate first = a.getAdmissionDate().toLocalDate();
        LocalDate today = HisClock.today();
        LocalDate end = a.getDischargeDate() != null ? a.getDischargeDate().toLocalDate() : today;
        if (!end.isAfter(first)) end = first.plusDays(1);

        Bed bed = a.getBed();
        Ward ward = bed != null ? bed.getWard() : a.getWard();
        String name = "Bed – " + (ward != null ? ward.getWardName() : "Ward") + (bed != null ? " (" + bed.getBedNumber() + ")" : "");
        BigDecimal rate = bed != null ? bed.getChargePerDay() : null;
        String dept = deptName(a.getDepartment());
        return first.datesUntil(end)
                .map(night -> new Charge("BED", a.getId() + "/" + night, "BED", name, "Room Charges", dept,
                        night, 1, rate, null, night.isBefore(today)))
                .toList();
    }

    /** One visit per doctor per day, however many times the doctor came. */
    private void visits(Admission a, String dept, List<Charge> out) {
        Map<String, Charge> byDoctorAndDay = new LinkedHashMap<>();
        for (DoctorRound r : roundRepo.findByAdmissionIdOrderByRoundAtDescIdDesc(a.getId()))
            visit(a, r.getDoctor() != null ? r.getDoctor() : a.getDoctor(), r.getRoundAt(), dept, byDoctorAndDay);
        for (IcuStay stay : icuStayRepo.findByAdmissionIdOrderByIdDesc(a.getId()))
            for (IcuRound r : icuRoundRepo.findByStayIdOrderByRecordedAtDescIdDesc(stay.getId()))
                visit(a, r.getDoctor() != null ? r.getDoctor() : stay.getIntensivist(), r.getRecordedAt(), dept, byDoctorAndDay);
        out.addAll(byDoctorAndDay.values());
    }

    private void visit(Admission a, Doctor d, LocalDateTime at, String dept, Map<String, Charge> seen) {
        if (d == null) return;
        LocalDate day = dayOf(at, a.getAdmissionDate());
        String id = a.getId() + "/" + d.getId() + "/" + day;
        seen.putIfAbsent(id, new Charge("VISIT", id, "VISIT", "Visit – " + People.name(d), "Consultation",
                d.getDepartment() != null ? deptName(d.getDepartment()) : dept, day, 1, d.getConsultationFee(), null, false));
    }

    /** OT charge sheet. A sheet the theatre marked as waived or already paid is not billed again. */
    private void theatre(Admission a, String dept, List<Charge> out) {
        List<OtBilling> sheets = otBillingRepo.findByAdmissionIdOrderByCreatedDateDesc(a.getId());
        if (sheets.isEmpty()) return;
        String procedure = otProcedureRepo.findTopByAdmissionIdOrderByCreatedDateDesc(a.getId())
                .map(OtProcedure::getProcedureName).orElse(null);
        String suffix = procedure == null ? "" : " – " + procedure;
        for (OtBilling b : sheets) {
            if ("WAIVED".equals(b.getPaymentStatus()) || "PAID".equals(b.getPaymentStatus())) continue;
            LocalDate day = b.getBillingDate() != null ? b.getBillingDate() : a.getAdmissionDate().toLocalDate();
            Map<String, Double> parts = new LinkedHashMap<>();
            parts.put("Theatre charges", b.getOtCharges());
            parts.put("Surgeon fee", b.getSurgeonCharges());
            parts.put("Anaesthesia fee", b.getAnesthesiologistCharges());
            parts.put("OT consumables", b.getConsumableCharges());
            parts.put("Implants", b.getImplantCharges());
            parts.put("OT nursing", b.getNursingCharges());
            parts.put("OT miscellaneous", b.getMiscCharges());
            if (parts.values().stream().allMatch(v -> v == null || v == 0))
                parts = Map.of("Surgery package", b.getTotalAmount() == null ? 0 : b.getTotalAmount());
            parts.forEach((label, amount) -> {
                if (amount != null && amount > 0)
                    out.add(new Charge("OT", b.getId() + "/" + label, "OT", label + suffix, "Surgery", dept,
                            day, 1, BigDecimal.valueOf(amount), null, false));
            });
        }
    }

    private void icu(Admission a, PriceList prices, List<Charge> out) {
        for (IcuStay stay : icuStayRepo.findByAdmissionIdOrderByIdDesc(a.getId())) {
            if (stay.getAdmittedAt() == null) continue;
            for (LocalDate day : ventilatorDays(stay))
                out.add(named(prices, "ICU", "vent/" + stay.getId() + "/" + day, "Ventilator Support (per day)", "Procedure", "Critical Care", day));
            for (IcuDevice d : deviceRepo.findByStayIdOrderByRecordedAtDescIdDesc(stay.getId())) {
                String service = DEVICE_SERVICES.get(d.getType());
                // Lines that came in with the patient were inserted, and charged, elsewhere
                if (service != null && !d.getInsertedAt().isBefore(stay.getAdmittedAt()))
                    out.add(named(prices, "ICU", "device/" + d.getId(), service, "Procedure", "Critical Care", d.getInsertedAt().toLocalDate()));
            }
            // Blood gases are often part of the ICU day rate, so they are billed only when the master has a price
            prices.service("Arterial Blood Gas (ABG)").ifPresent(s ->
                    abgRepo.findByStayIdOrderByRecordedAtDescIdDesc(stay.getId()).forEach(g ->
                            out.add(fromService(s, "ICU", "abg/" + g.getId(), "Critical Care", g.getRecordedAt().toLocalDate()))));
        }
    }

    /** Calendar days on which the patient was on invasive or non-invasive ventilation. */
    public SortedSet<LocalDate> ventilatorDays(IcuStay stay) {
        List<IcuVentilation> rows = new ArrayList<>(ventilationRepo.findByStayIdOrderByRecordedAtDescIdDesc(stay.getId()));
        Collections.reverse(rows);
        SortedSet<LocalDate> days = new TreeSet<>();
        LocalDateTime endOfStay = stay.getEndedAt() != null ? stay.getEndedAt() : HisClock.now();
        for (int i = 0; i < rows.size(); i++) {
            IcuVentilation v = rows.get(i);
            boolean ventilated = !"STOP".equals(v.getEvent()) && Set.of("INVASIVE", "NIV").contains(v.getSupport());
            if (!ventilated) continue;
            LocalDateTime until = i + 1 < rows.size() ? rows.get(i + 1).getRecordedAt() : endOfStay;
            v.getRecordedAt().toLocalDate().datesUntil(until.toLocalDate().plusDays(1)).forEach(days::add);
        }
        return days;
    }

    // ── Emergency ─────────────────────────────────────────────────────────────

    /** The doctor, once one has seen the patient, and every medicine and procedure that was carried out. */
    private void emergency(EmergencyVisit v, PriceList prices, List<Charge> out) {
        String dept = "Emergency";
        if (v.getSeenAt() != null) out.add(named(prices, "EMERGENCY", "visit/" + v.getId(), "Emergency Consultation", "Consultation", dept, v.getSeenAt().toLocalDate()));
        for (EmergencyTreatment t : treatmentRepo.findByVisitIdOrderByRecordedAtDescIdDesc(v.getId())) {
            if (!"DONE".equals(t.getStatus())) continue;
            String id = "treatment/" + t.getId();
            LocalDate day = dayOf(t.getDoneAt(), v.getArrivedAt());
            if (t.getService() != null) out.add(fromService(t.getService(), "EMERGENCY", id, dept, day));
            else if ("PROCEDURE".equals(t.getKind())) out.add(named(prices, "EMERGENCY", id, t.getName(), "Procedure", dept, day));
            else out.add(new Charge("EMERGENCY", id, t.getMedicine() != null ? t.getMedicine().getMedicineCode() : "MED", t.getName(), "Pharmacy", dept, day, t.getQuantity(),
                        t.getMedicine() == null ? null : t.getMedicine().getSellingPrice() != null ? t.getMedicine().getSellingPrice() : t.getMedicine().getUnitPrice(), null, false));
        }
    }

    /** The number of the visit that a charge of the emergency department belongs to. */
    public String emergencyNumber(String sourceId) {
        Long id = Long.valueOf(sourceId.substring(sourceId.indexOf('/') + 1));
        return (sourceId.startsWith("visit/") ? emergencyRepo.findById(id) : treatmentRepo.findById(id).map(EmergencyTreatment::getVisit)).map(EmergencyVisit::getVisitNumber).orElse(null);
    }

    /** True while no stay in the hospital has taken over the bill of this visit. */
    public static boolean paysAlone(EmergencyVisit v) { return v.getAdmission() == null || v.getAdmission().getStatus() == Admission.Status.PENDING; }

    /** The moment from which on everything belongs to this stay. */
    private LocalDateTime begin(Admission a) {
        return emergencyRepo.findByAdmissionIdOrderByIdDesc(a.getId()).stream().map(EmergencyVisit::getArrivedAt).filter(t -> t.isBefore(a.getAdmissionDate())).min(Comparator.naturalOrder()).orElse(a.getAdmissionDate());
    }

    // ── Outpatient ────────────────────────────────────────────────────────────

    /**
     * Charges of one OPD visit: the consultation, and orders and emergency visits from that day until the patient's next visit.
     * Without an appointment it is a walk-in bill for whatever was ordered recently.
     */
    public List<Charge> forOutpatient(Patient patient, Appointment ap, PriceList prices) {
        List<Charge> out = new ArrayList<>();
        LocalDateTime from = HisClock.today().minusDays(WALK_IN_DAYS).atStartOfDay();
        LocalDateTime to = HisClock.now();
        String dept = null;

        if (ap != null) {
            from = ap.getAppointmentDate().atStartOfDay();
            to = appointmentRepo.findByPatientIdOrderById(patient.getId()).stream()
                    .filter(ChargeCollector::attended)
                    .map(Appointment::getAppointmentDate)
                    .filter(d -> d.isAfter(ap.getAppointmentDate()))
                    .min(Comparator.naturalOrder())
                    .map(LocalDate::atStartOfDay).orElse(to);
            dept = deptName(ap.getDepartment() != null ? ap.getDepartment() : ap.getDoctor().getDepartment());
            if (attended(ap))
                out.add(new Charge("VISIT", "appt/" + ap.getId(), "CONSULT", "Consultation – " + People.name(ap.getDoctor()),
                        "Consultation", dept, ap.getAppointmentDate(), 1, ap.getDoctor().getConsultationFee(), null, false));
            referrals(referralRepo.findByPatientIdOrderByIdDesc(patient.getId()).stream()
                    .filter(r -> r.getAppointment() != null && r.getAppointment().getId().equals(ap.getId())).toList(), out);
        }

        // Anything ordered while the patient was admitted belongs to the inpatient bill
        Map<Admission, LocalDateTime> stays = new LinkedHashMap<>();
        admissionRepo.findByPatientIdOrderById(patient.getId()).stream().filter(a -> a.getStatus() != Admission.Status.PENDING).forEach(a -> stays.put(a, begin(a)));
        LocalDateTime start = from, end = to;
        Predicate<LocalDateTime> mine = t -> !t.isBefore(start) && t.isBefore(end) && stays.entrySet().stream().noneMatch(s -> covers(s.getKey(), s.getValue(), t));
        emergencyRepo.findByPatientIdOrderByArrivedAtDescIdDesc(patient.getId()).stream().filter(v -> paysAlone(v) && mine.test(v.getArrivedAt())).forEach(v -> emergency(v, prices, out));
        orders(patient, mine, prices, dept, out);
        return out;
    }

    private static boolean attended(Appointment ap) {
        return Set.of(Appointment.Status.CHECKED_IN, Appointment.Status.IN_PROGRESS, Appointment.Status.COMPLETED).contains(ap.getStatus());
    }

    private static boolean covers(Admission a, LocalDateTime begin, LocalDateTime t) {
        return !t.isBefore(begin) && (a.getDischargeDate() == null || !t.isAfter(a.getDischargeDate()));
    }

    // ── Shared ────────────────────────────────────────────────────────────────

    private void orders(Patient p, Predicate<LocalDateTime> inVisit, PriceList prices, String dept, List<Charge> out) {
        for (LabOrder o : labRepo.findByPatientIdOrderByIdDesc(p.getId()))
            if (o.getStatus() != LabOrder.Status.REJECTED && inVisit.test(o.getCreatedDate()))
                out.add(named(prices, "LAB", String.valueOf(o.getId()), o.getTestName(), "Investigation", "Laboratory", o.getCreatedDate().toLocalDate()));

        for (RadiologyOrder o : radiologyRepo.findByPatientIdOrderByIdDesc(p.getId()))
            if (inVisit.test(o.getCreatedDate()))
                out.add(new Charge("RADIOLOGY", String.valueOf(o.getId()),
                        prices.radiology(o.getProcedure()).map(m -> m.getProcedureCode()).orElse("RAD"),
                        o.getProcedure(), "Radiology", "Radiology", o.getCreatedDate().toLocalDate(), 1,
                        prices.radiology(o.getProcedure()).map(m -> m.getChargeAmount())
                                .orElseGet(() -> prices.service(o.getProcedure()).map(Service::getSellingPrice).orElse(null)), null, false));

        for (PharmacyOrder o : pharmacyRepo.findByPatientIdOrderByIdDesc(p.getId())) {
            if (o.getStatus() != PharmacyOrder.Status.DISPENSED || !inVisit.test(o.getCreatedDate())) continue;
            for (PharmacyOrderItem i : o.getItems()) {
                int qty = i.getQuantityDispensed() != null ? i.getQuantityDispensed() : 0;
                if (qty > 0)
                    out.add(new Charge("PHARMACY", String.valueOf(i.getId()),
                            i.getMedicine() != null ? i.getMedicine().getMedicineCode() : "MED",
                            i.getMedicineName(), "Pharmacy", "Pharmacy", dayOf(o.getDispensedAt(), o.getCreatedDate()),
                            qty, i.getUnitPrice(), null, false));
            }
        }

        // Every unit that left the blood bank and did not come back
        for (BloodMatch m : bloodRepo.findByRequestPatientIdAndIssuedAtNotNullOrderByIssuedAtDescIdDesc(p.getId()))
            if (m.getStatus() != BloodMatch.Status.RETURNED && inVisit.test(m.getIssuedAt()))
                out.add(named(prices, "BLOOD", String.valueOf(m.getId()), BloodRules.Component.of(m.getUnit().getComponent()).service, "Blood", "Blood Bank", m.getIssuedAt().toLocalDate()));
    }

    private void referrals(List<Referral> referrals, List<Charge> out) {
        for (Referral r : referrals)
            if ("RESPONDED".equals(r.getStatus()) && r.getToDoctor() != null)
                out.add(new Charge("REFERRAL", String.valueOf(r.getId()), "REFERRAL", "Cross consultation – " + People.name(r.getToDoctor()),
                        "Consultation", deptName(r.getToDepartment()), r.getRespondedAt().toLocalDate(), 1,
                        r.getToDoctor().getConsultationFee(), null, false));
    }

    /** A charge that must be billed: without a price in the Services master it still appears, waiting for one. */
    private Charge named(PriceList prices, String type, String id, String name, String category, String dept, LocalDate day) {
        return prices.service(name)
                .map(s -> fromService(s, type, id, dept, day))
                .orElseGet(() -> new Charge(type, id, type, name, category, dept, day, 1, null, null, false));
    }

    private Charge fromService(Service s, String type, String id, String dept, LocalDate day) {
        return new Charge(type, id, s.getServiceCode(), s.getServiceName(),
                s.getServiceCategory() != null ? s.getServiceCategory() : "Other", dept, day, 1,
                s.getSellingPrice(), s.getTaxPercent(), false);
    }

    private static LocalDate dayOf(LocalDateTime t, LocalDateTime fallback) { return (t != null ? t : fallback).toLocalDate(); }

    private static String deptName(Department d) { return d == null ? null : d.getName(); }
}
