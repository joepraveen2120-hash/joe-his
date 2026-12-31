package com.joe.his.service.billing;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.billing.BillPayment;
import com.joe.his.entity.emergency.EmergencyVisit;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.patient.Patient;
import com.joe.his.repository.*;
import com.joe.his.repository.billing.*;
import com.joe.his.repository.bloodbank.BloodMatchRepository;
import com.joe.his.repository.discharge.DischargeCaseRepository;
import com.joe.his.repository.emergency.EmergencyVisitRepository;
import com.joe.his.util.Money;
import com.joe.his.util.People;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/** Read-only lists and totals for the cashier. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class BillingWorklistService {

    private final BillRepository billRepo;
    private final BillItemRepository itemRepo;
    private final BillPaymentRepository paymentRepo;
    private final AdmissionRepository admissionRepo;
    private final AppointmentRepository appointmentRepo;
    private final LabOrderRepository labRepo;
    private final RadiologyOrderRepository radiologyRepo;
    private final PharmacyOrderRepository pharmacyRepo;
    private final DischargeCaseRepository dischargeRepo;
    private final EmergencyVisitRepository emergencyRepo;
    private final BloodMatchRepository bloodRepo;
    private final ChargeCollector collector;

    /** Everyone in a bed, plus patients who left with a bill that is unsettled or was never finalized. */
    public List<Map<String, Object>> inpatients() {
        PriceList prices = collector.priceList();
        Set<Long> leaving = dischargeRepo.findByStatusOrderById("IN_PROGRESS").stream().map(c -> c.getAdmission().getId()).collect(Collectors.toSet());
        Map<Long, Admission> admissions = new LinkedHashMap<>();
        admissionRepo.findInHouse().forEach(a -> admissions.put(a.getId(), a));
        billRepo.findInpatientDues().forEach(b -> admissions.putIfAbsent(b.getAdmission().getId(), b.getAdmission()));

        List<Map<String, Object>> rows = new ArrayList<>();
        for (Admission a : admissions.values()) {
            Bill bill = billRepo.findLiveByAdmission(a.getId()).stream().findFirst().orElse(null);
            List<Charge> fresh = unbilled(a.getPatient(), collector.forAdmission(a, prices));
            Map<String, Object> row = patientRow(a.getPatient(), a.getDepartment(), People.name(a.getDoctor()));
            row.put("admissionId", a.getId());
            row.put("admissionNumber", a.getAdmissionNumber());
            row.put("admissionDate", a.getAdmissionDate());
            row.put("inHouse", a.isInHouse());
            row.put("dischargeInProgress", leaving.contains(a.getId()));
            row.put("ward", a.getWard() != null ? a.getWard().getWardName() : null);
            row.put("bed", a.getBed() != null ? a.getBed().getBedNumber() : null);
            row.put("payer", a.getPayer());
            addMoney(row, bill, fresh);
            rows.add(row);
        }
        return rows;
    }

    /** OPD visits in the period, plus emergency patients who went home, and patients who had tests or medicines without a visit. */
    public List<Map<String, Object>> outpatients(LocalDate from, LocalDate to) {
        PriceList prices = collector.priceList();
        List<Appointment> visits = appointmentRepo.findByDateBetween(from, to).stream()
                .filter(a -> Set.of(Appointment.Status.CHECKED_IN, Appointment.Status.IN_PROGRESS, Appointment.Status.COMPLETED).contains(a.getStatus()))
                .toList();
        Map<Long, List<Bill>> bills = visits.isEmpty() ? Map.of()
                : billRepo.findLiveByAppointments(visits.stream().map(Appointment::getId).toList()).stream()
                    .collect(Collectors.groupingBy(b -> b.getAppointment().getId()));

        List<Map<String, Object>> rows = new ArrayList<>();
        Set<Long> seen = new HashSet<>();
        for (Appointment ap : visits) {
            seen.add(ap.getPatient().getId());
            List<Bill> own = bills.getOrDefault(ap.getId(), List.of());
            Map<String, Object> row = patientRow(ap.getPatient(), ap.getDepartment(), People.name(ap.getDoctor()));
            row.put("appointmentId", ap.getId());
            row.put("visitNumber", ap.getAppointmentNumber());
            row.put("visitDate", ap.getAppointmentDate());
            row.put("token", ap.getTokenNumber());
            addMoney(row, own.isEmpty() ? null : own.get(0), unbilled(ap.getPatient(), collector.forOutpatient(ap.getPatient(), ap, prices)));
            rows.add(row);
        }

        Map<Long, Patient> others = new LinkedHashMap<>();
        LocalDateTime start = from.atStartOfDay(), end = to.plusDays(1).atStartOfDay();
        labRepo.findByOrderedAtBetween(start, end).forEach(o -> others.put(o.getPatient().getId(), o.getPatient()));
        radiologyRepo.findByCreatedDateBetween(start, end).forEach(o -> others.put(o.getPatient().getId(), o.getPatient()));
        pharmacyRepo.findByCreatedDateBetweenOrderById(start, end).forEach(o -> others.put(o.getPatient().getId(), o.getPatient()));
        bloodRepo.findByIssuedAtBetweenOrderByIssuedAtDescIdDesc(start, end).forEach(m -> others.put(m.getRequest().getPatient().getId(), m.getRequest().getPatient()));
        Map<Long, EmergencyVisit> emergencies = new HashMap<>();
        emergencyRepo.findByArrivedAtBetweenOrderByArrivedAtDescIdDesc(start, end).stream().filter(ChargeCollector::paysAlone).forEach(v -> {
            emergencies.putIfAbsent(v.getPatient().getId(), v);
            others.put(v.getPatient().getId(), v.getPatient());
        });
        others.keySet().removeAll(seen);
        for (Patient p : others.values()) {
            List<Charge> fresh = unbilled(p, collector.forOutpatient(p, null, prices));
            Bill open = billRepo.findLiveByPatient(p.getId()).stream()
                    .filter(b -> b.getAdmission() == null && b.getAppointment() == null && !b.getBillDate().isBefore(start)).findFirst().orElse(null);
            if (fresh.isEmpty() && open == null) continue;
            EmergencyVisit v = emergencies.get(p.getId());
            Map<String, Object> row = patientRow(p, null, v != null ? People.name(v.getDoctor()) : null);
            if (v != null) {
                row.put("department", "Emergency");
                row.put("emergencyNumber", v.getVisitNumber());
                row.put("emergencyHere", v.getStatus() != EmergencyVisit.Status.CLOSED);
            }
            row.put("visitDate", open != null ? open.getBillDate().toLocalDate() : fresh.get(0).date());
            row.put("walkIn", true);
            addMoney(row, open, fresh);
            rows.add(row);
        }
        return rows;
    }

    private List<Charge> unbilled(Patient p, List<Charge> charges) {
        Set<String> billed = itemRepo.findBilledKeys(p.getId(), 0L);
        return charges.stream().filter(c -> !billed.contains(c.key())).toList();
    }

    private static Map<String, Object> patientRow(Patient p, Department d, String doctor) {
        Map<String, Object> row = new LinkedHashMap<>();
        row.put("patientId", p.getId());
        row.put("patientName", People.name(p));
        row.put("mrn", p.getMrn());
        row.put("phone", p.getPhone());
        row.put("department", d != null ? d.getName() : null);
        row.put("doctor", doctor);
        return row;
    }

    private static void addMoney(Map<String, Object> row, Bill bill, List<Charge> fresh) {
        row.put("billId", bill != null ? bill.getId() : null);
        row.put("billNumber", bill != null ? bill.getBillNumber() : null);
        row.put("stage", bill != null ? bill.getStage() : null);
        row.put("status", bill != null ? bill.getStatus() : null);
        row.put("netAmount", bill != null ? bill.getNetAmount() : Money.ZERO);
        row.put("insuranceAmount", bill != null ? Money.of(bill.getInsuranceAmount()) : Money.ZERO);
        row.put("patientPaid", bill != null ? Money.of(bill.getPatientPaid()) : Money.ZERO);
        row.put("patientBalance", bill != null ? Money.of(bill.getPatientBalance()) : Money.ZERO);
        row.put("newCharges", fresh.size());
        row.put("newAmount", fresh.stream().map(c -> Money.of(c.price()).multiply(BigDecimal.valueOf(c.quantity()))).reduce(Money.ZERO, BigDecimal::add));
        row.put("unpriced", fresh.stream().filter(c -> c.price() == null).count());
    }

    // ── Collections ───────────────────────────────────────────────────────────

    public List<Map<String, Object>> receipts(LocalDate from, LocalDate to) {
        return paymentRepo.findBetween(from.atStartOfDay(), to.plusDays(1).atStartOfDay()).stream().map(p -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", p.getId());
            row.put("receiptNumber", p.getReceiptNumber());
            row.put("kind", p.getKind());
            row.put("amount", p.getAmount());
            row.put("mode", p.getMode());
            row.put("reference", p.getReference());
            row.put("receivedBy", p.getReceivedBy());
            row.put("paidAt", p.getPaidAt());
            row.put("remarks", p.getRemarks());
            row.put("billId", p.getBill().getId());
            row.put("billNumber", p.getBill().getBillNumber());
            row.put("billType", p.getBill().getBillType());
            row.put("patientName", People.name(p.getBill().getPatient()));
            row.put("mrn", p.getBill().getPatient().getMrn());
            return row;
        }).toList();
    }

    public Map<String, Object> summary(LocalDate from, LocalDate to) {
        List<BillPayment> cash = moneyIn(from, to);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("collected", total(cash));
        out.put("refunded", total(cash.stream().filter(p -> "REFUND".equals(p.getKind())).toList()).negate());
        out.put("byMode", totals(cash, p -> p.getMode() == null ? "OTHER" : p.getMode()));
        out.put("byCashier", totals(cash, p -> p.getReceivedBy() == null ? "—" : p.getReceivedBy()));
        out.put("byDay", from.datesUntil(to.plusDays(1)).map(d -> Map.of("date", d,
                "amount", total(cash.stream().filter(p -> p.getPaidAt().toLocalDate().equals(d)).toList()))).toList());
        out.put("byCategory", pairs(itemRepo.sumByCategory(from, to)));
        out.put("byDepartment", pairs(itemRepo.sumByDepartment(from, to)));

        BigDecimal patientDues = Money.ZERO, insurerDues = Money.ZERO, advances = Money.ZERO;
        for (Bill b : billRepo.findUnsettled()) {
            if (BillingService.OPEN.equals(b.getStage())) {
                advances = advances.add(Money.of(b.getPatientPaid()));
            } else {
                BigDecimal patient = Money.of(b.getPatientBalance()).max(Money.ZERO);
                patientDues = patientDues.add(patient);
                insurerDues = insurerDues.add(Money.of(b.getBalanceAmount()).subtract(Money.of(b.getPatientBalance())).max(Money.ZERO));
            }
        }
        out.put("patientDues", patientDues);
        out.put("insurerDues", insurerDues);
        out.put("advancesHeld", advances);
        return out;
    }

    /** Money received from patients and insurers in the period, less refunds. */
    public BigDecimal collected(LocalDate from, LocalDate to) { return total(moneyIn(from, to)); }

    private List<BillPayment> moneyIn(LocalDate from, LocalDate to) {
        return paymentRepo.findBetween(from.atStartOfDay(), to.plusDays(1).atStartOfDay()).stream()
                .filter(p -> !Set.of("TDS", "WRITE_OFF").contains(p.getKind())).toList();
    }

    private static BigDecimal signed(BillPayment p) { return "REFUND".equals(p.getKind()) ? p.getAmount().negate() : p.getAmount(); }

    private static BigDecimal total(List<BillPayment> list) {
        return list.stream().map(BillingWorklistService::signed).reduce(Money.ZERO, BigDecimal::add);
    }

    private static List<Map<String, Object>> totals(List<BillPayment> list, Function<BillPayment, String> by) {
        return list.stream().collect(Collectors.groupingBy(by)).entrySet().stream()
                .map(e -> Map.<String, Object>of("name", e.getKey(), "amount", total(e.getValue()), "count", e.getValue().size()))
                .sorted(Comparator.comparing((Map<String, Object> m) -> (BigDecimal) m.get("amount")).reversed()).toList();
    }

    private static List<Map<String, Object>> pairs(List<Object[]> rows) {
        return rows.stream().map(r -> Map.of("name", r[0], "amount", r[1])).toList();
    }
}
