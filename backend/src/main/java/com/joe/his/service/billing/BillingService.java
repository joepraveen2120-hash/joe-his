package com.joe.his.service.billing;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.billing.BillItem;
import com.joe.his.entity.billing.BillPayment;
import com.joe.his.entity.insurance.InsuranceCase;
import com.joe.his.entity.master.Service;
import com.joe.his.entity.patient.Patient;
import com.joe.his.repository.*;
import com.joe.his.repository.billing.*;
import com.joe.his.repository.insurance.InsuranceCaseRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.ActivityService;
import com.joe.his.service.Locks;
import com.joe.his.util.ApiException;
import com.joe.his.util.HisClock;
import com.joe.his.util.Money;
import com.joe.his.util.Numbers;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

import static com.joe.his.util.BodyMapper.*;

/**
 * One bill per inpatient stay, one or more per OPD visit.
 *
 * OPEN: charges are captured from the clinical modules and advances can be taken.
 * FINALIZED: charges are locked and the patient's and insurer's shares are settled.
 */
@org.springframework.stereotype.Service
@RequiredArgsConstructor
@Transactional
public class BillingService {

    public static final String OPEN = "OPEN";
    public static final String FINALIZED = "FINALIZED";
    private static final Set<String> MODES = Set.of("CASH", "CARD", "UPI", "NEFT", "CHEQUE");

    private final BillRepository billRepo;
    private final BillItemRepository itemRepo;
    private final BillPaymentRepository paymentRepo;
    private final AdmissionRepository admissionRepo;
    private final AppointmentRepository appointmentRepo;
    private final PatientRepository patientRepo;
    private final ServiceRepository serviceRepo;
    private final InsuranceCaseRepository insuranceRepo;
    private final ChargeCollector collector;
    private final Locks locks;
    private final ActivityService activity;
    private final PermissionGuard perm;

    // ── Opening ───────────────────────────────────────────────────────────────

    public Bill openForAdmission(Long admissionId) {
        Admission a = admissionRepo.findById(admissionId).orElseThrow(() -> ApiException.notFound("Admission"));
        if (a.getStatus() == Admission.Status.PENDING)
            throw ApiException.conflict("The admission is not confirmed yet");
        locks.patient(a.getPatient().getId());
        Bill bill = billRepo.findLiveByAdmission(admissionId).stream().findFirst().orElse(null);
        if (bill == null) {
            bill = create(a.getPatient(), "IPD");
            bill.setAdmission(a);
            bill.setAdmissionNumber(a.getAdmissionNumber());
            bill.setPayer(a.getPayer());
            activity.log("BILLING", bill.getId(), "Bill opened", "Inpatient bill for " + a.getAdmissionNumber());
        }
        capture(bill);
        return bill;
    }

    /** Returns the visit's open bill, or a new one when charges were added after the last bill was settled. */
    public Bill openForAppointment(Long appointmentId) {
        Appointment ap = appointmentRepo.findById(appointmentId).orElseThrow(() -> ApiException.notFound("Appointment"));
        return openOutpatient(ap.getPatient(), ap);
    }

    public Bill openWalkIn(Long patientId) {
        return openOutpatient(patientRepo.findById(patientId).orElseThrow(() -> ApiException.notFound("Patient")), null);
    }

    private Bill openOutpatient(Patient patient, Appointment ap) {
        locks.patient(patient.getId());
        List<Bill> visitBills = billRepo.findLiveByPatient(patient.getId()).stream()
                .filter(b -> b.getAdmission() == null && Objects.equals(idOf(b.getAppointment()), idOf(ap))).toList();
        Bill bill = visitBills.stream().filter(b -> OPEN.equals(b.getStage())).findFirst().orElse(null);
        if (bill == null) {
            Set<String> billed = itemRepo.findBilledKeys(patient.getId(), 0L);
            boolean nothingNew = collector.forOutpatient(patient, ap, collector.priceList()).stream().allMatch(c -> billed.contains(c.key()));
            if (nothingNew && !visitBills.isEmpty()) return visitBills.get(0);
            bill = create(patient, "OPD");
            bill.setAppointment(ap);
            activity.log("BILLING", bill.getId(), "Bill opened",
                    ap != null ? "OPD visit " + ap.getAppointmentNumber() : "Walk-in bill");
        }
        capture(bill);
        return bill;
    }

    private Bill create(Patient patient, String type) {
        Bill b = new Bill();
        b.setBillNumber(Numbers.temporary());
        b.setPatient(patient);
        b.setBillType(type);
        b.setStage(OPEN);
        b.setStatus(Bill.Status.PENDING);
        b.setBillDate(HisClock.now());
        billRepo.save(b);
        b.setBillNumber(Numbers.of("BILL", b.getId()));
        return b;
    }

    // ── Charge capture ────────────────────────────────────────────────────────

    public Bill refresh(Long billId) {
        Bill bill = lock(billId);
        requireOpen(bill);
        capture(bill);
        return bill;
    }

    /**
     * Brings an open bill in line with the clinical modules: adds new charges, updates changed ones and drops
     * withdrawn ones. Lines that billing staff edited or excluded are left as they are.
     */
    private void capture(Bill bill) {
        if (!OPEN.equals(bill.getStage())) return;
        Set<String> onOtherBills = itemRepo.findBilledKeys(bill.getPatient().getId(), bill.getId());
        Map<String, BillItem> onThisBill = bill.getItems().stream().filter(i -> i.getSourceId() != null)
                .collect(Collectors.toMap(BillingService::key, i -> i, (x, y) -> x));
        Set<String> current = new HashSet<>();

        for (Charge c : collector.collect(bill, collector.priceList())) {
            current.add(c.key());
            if (onOtherBills.contains(c.key())) continue;
            BillItem item = onThisBill.get(c.key());
            if (item == null) {
                item = new BillItem();
                item.setBill(bill);
                item.setSourceType(c.type());
                item.setSourceId(c.sourceId());
                bill.getItems().add(item);
            } else if (c.fixed() || Boolean.TRUE.equals(item.getEdited()) || !item.getActive()) {
                continue;
            }
            item.setServiceCode(c.code());
            item.setServiceName(cut(c.name(), 100));
            item.setServiceCategory(c.category());
            item.setDepartment(c.department());
            item.setServiceDate(c.date());
            item.setQuantity(c.quantity());
            item.setUnitCost(Money.of(c.price()));
            item.setPriceConfirmed(c.price() != null);
            item.setTax(Money.percent(lineGross(item), c.taxPercent()));
        }
        bill.getItems().removeIf(i -> i.getSourceId() != null && !current.contains(key(i)) && !Boolean.TRUE.equals(i.getEdited()));
        if (bill.getAdmission() != null) bill.setInsuranceAmount(approvedFor(bill.getAdmission().getId()));
        else if (bill.getAppointment() == null) bill.setEmergencyNumber(bill.getItems().stream().filter(i -> "EMERGENCY".equals(i.getSourceType()) && i.getSourceId() != null)
                .map(i -> collector.emergencyNumber(i.getSourceId())).filter(Objects::nonNull).findFirst().orElse(null));
        recalculate(bill);
    }

    /** Charges that were recorded after an inpatient bill was finalized. */
    @Transactional(readOnly = true)
    public List<Charge> missedCharges(Bill bill) {
        if (!FINALIZED.equals(bill.getStage()) || bill.getAdmission() == null) return List.of();
        Set<String> billed = itemRepo.findBilledKeys(bill.getPatient().getId(), 0L);
        return collector.collect(bill, collector.priceList()).stream().filter(c -> !billed.contains(c.key())).toList();
    }

    // ── Lines ─────────────────────────────────────────────────────────────────

    public Bill addItem(Long billId, Map<String, Object> body) {
        Bill bill = lock(billId);
        requireOpen(bill);
        BillItem i = new BillItem();
        i.setBill(bill);
        i.setSourceType("MANUAL");
        BigDecimal taxPercent = null;
        if (id(body, "serviceId") != null) {
            Service s = serviceRepo.findById(id(body, "serviceId")).orElseThrow(() -> ApiException.notFound("Service"));
            i.setServiceCode(s.getServiceCode());
            i.setServiceName(s.getServiceName());
            i.setServiceCategory(s.getServiceCategory());
            i.setDepartment(s.getDepartment() != null ? s.getDepartment().getName() : null);
            i.setUnitCost(Money.of(s.getSellingPrice()));
            taxPercent = s.getTaxPercent();
        } else {
            i.setServiceCode("MANUAL");
            i.setServiceName(cut(required(body, "serviceName", "Description"), 100));
            i.setServiceCategory(str(body, "serviceCategory") != null ? str(body, "serviceCategory") : "Other");
        }
        if (money(body, "unitCost") != null) i.setUnitCost(money(body, "unitCost"));
        i.setQuantity(quantity(body, 1));
        i.setServiceDate(str(body, "serviceDate") != null ? LocalDate.parse(str(body, "serviceDate")) : HisClock.today());
        i.setPriceConfirmed(true);
        i.setTax(Money.percent(lineGross(i), taxPercent));
        bill.getItems().add(i);
        recalculate(bill);
        activity.log("BILLING", billId, "Charge added", i.getServiceName() + " × " + i.getQuantity() + " at " + Money.rupees(i.getUnitCost()));
        return bill;
    }

    public Bill updateItem(Long billId, Long itemId, Map<String, Object> body) {
        Bill bill = lock(billId);
        requireOpen(bill);
        BillItem i = bill.getItems().stream().filter(x -> x.getId().equals(itemId)).findFirst()
                .orElseThrow(() -> ApiException.notFound("Charge"));
        if (body.containsKey("active")) {
            boolean include = bool(body, "active");
            if (!include && "MANUAL".equals(i.getSourceType())) bill.getItems().remove(i);
            else i.setActive(include);
            activity.log("BILLING", billId, include ? "Charge restored" : "Charge removed",
                    i.getServiceName() + (str(body, "reason") != null ? " – " + str(body, "reason") : ""));
        } else {
            BigDecimal oldGross = lineGross(i), oldTax = Money.of(i.getTax());
            i.setQuantity(quantity(body, i.getQuantity()));
            if (money(body, "unitCost") != null) {
                if (money(body, "unitCost").signum() < 0) throw ApiException.badRequest("Price cannot be negative");
                i.setUnitCost(money(body, "unitCost"));
                i.setPriceConfirmed(true);
            }
            BigDecimal gross = lineGross(i);
            if (money(body, "discount") != null) i.setDiscount(money(body, "discount"));
            if (Money.of(i.getDiscount()).signum() < 0 || Money.of(i.getDiscount()).compareTo(gross) > 0)
                throw ApiException.badRequest("Discount must be between 0 and the line amount");
            // Keep the line's tax rate when its amount changes
            i.setTax(oldGross.signum() == 0 ? Money.ZERO : Money.of(oldTax.multiply(gross).divide(oldGross, 4, RoundingMode.HALF_UP)));
            i.setEdited(true);
            activity.log("BILLING", billId, "Charge edited",
                    i.getServiceName() + ": " + i.getQuantity() + " × " + Money.rupees(i.getUnitCost()) + ", discount " + Money.rupees(i.getDiscount()));
        }
        recalculate(bill);
        return bill;
    }

    public Bill setConcession(Long billId, Map<String, Object> body) {
        Bill bill = lock(billId);
        requireOpen(bill);
        BigDecimal amount = Money.of(money(body, "amount"));
        BigDecimal max = Money.of(bill.getSubtotal()).subtract(lineDiscounts(bill));
        if (amount.signum() < 0 || amount.compareTo(max) > 0)
            throw ApiException.badRequest("Concession must be between 0 and " + Money.rupees(max));
        boolean given = amount.signum() > 0;
        bill.setConcession(amount);
        bill.setConcessionReason(given ? required(body, "reason", "Reason") : null);
        bill.setConcessionApprovedBy(given ? required(body, "approvedBy", "Approved by") : null);
        recalculate(bill);
        activity.log("BILLING", billId, given ? "Concession given" : "Concession removed",
                given ? Money.rupees(amount) + ", approved by " + bill.getConcessionApprovedBy() + " – " + bill.getConcessionReason() : null);
        return bill;
    }

    // ── Stages ────────────────────────────────────────────────────────────────

    public Bill finalizeBill(Long billId) {
        Bill bill = lock(billId);
        requireOpen(bill);
        capture(bill);
        List<BillItem> lines = active(bill);
        if (lines.isEmpty()) throw ApiException.badRequest("The bill has no charges");
        long unpriced = lines.stream().filter(i -> Boolean.FALSE.equals(i.getPriceConfirmed())).count();
        if (unpriced > 0)
            throw ApiException.badRequest(unpriced + (unpriced == 1 ? " charge has" : " charges have") + " no price. Set a price or remove the charge first.");
        bill.setStage(FINALIZED);
        bill.setFinalizedAt(HisClock.now());
        bill.setFinalizedBy(perm.currentName());
        recalculate(bill);
        activity.log("BILLING", billId, "Bill finalized", "Net " + Money.rupees(bill.getNetAmount()) + ", patient share " + Money.rupees(bill.getPatientPayable())
                + (Money.positive(bill.getInsuranceAmount()) ? ", insurer share " + Money.rupees(bill.getInsuranceAmount()) : ""));
        return bill;
    }

    public Bill reopen(Long billId, String reason) {
        Bill bill = lock(billId);
        if (!FINALIZED.equals(bill.getStage())) throw ApiException.conflict("The bill is already open");
        if (bill.getAdmission() != null && insuranceRepo.findLiveByAdmission(bill.getAdmission().getId()).stream()
                .anyMatch(c -> c.getClaimSubmittedAt() != null))
            throw ApiException.conflict("The insurance claim is already submitted for this bill, so it cannot be reopened");
        bill.setStage(OPEN);
        bill.setFinalizedAt(null);
        bill.setFinalizedBy(null);
        capture(bill);
        activity.log("BILLING", billId, "Bill reopened", reason);
        return bill;
    }

    public Bill cancel(Long billId, String reason) {
        Bill bill = lock(billId);
        if (Money.of(bill.getPaidAmount()).signum() != 0)
            throw ApiException.conflict("Refund the " + Money.rupees(bill.getPaidAmount()) + " received before cancelling the bill");
        bill.setStatus(Bill.Status.CANCELLED);
        bill.setCancelReason(cut(reason, 255));
        activity.log("BILLING", billId, "Bill cancelled", reason);
        return bill;
    }

    // ── Money ─────────────────────────────────────────────────────────────────

    /** Advance on a running inpatient bill, otherwise a receipt against what the patient owes. */
    public BillPayment collect(Long billId, Map<String, Object> body) {
        Bill bill = lock(billId);
        BigDecimal amount = positiveAmount(body);
        if (OPEN.equals(bill.getStage()) && "OPD".equals(bill.getBillType())) finalizeBill(billId);
        boolean advance = OPEN.equals(bill.getStage());
        if (!advance && amount.compareTo(bill.getPatientBalance()) > 0)
            throw ApiException.badRequest(bill.getPatientBalance().signum() > 0
                    ? "Only " + Money.rupees(bill.getPatientBalance()) + " is due from the patient" : "Nothing is due from the patient");
        return pay(bill, advance ? "ADVANCE" : "RECEIPT", amount, body);
    }

    public BillPayment refund(Long billId, Map<String, Object> body) {
        Bill bill = lock(billId);
        BigDecimal amount = positiveAmount(body);
        required(body, "remarks", "Reason for the refund");
        if (amount.compareTo(Money.of(bill.getPatientPaid())) > 0)
            throw ApiException.badRequest("The patient has paid " + Money.rupees(bill.getPatientPaid()) + "; the refund cannot be more");
        return pay(bill, "REFUND", amount, body);
    }

    private BillPayment pay(Bill bill, String kind, BigDecimal amount, Map<String, Object> body) {
        String mode = required(body, "mode", "Payment mode");
        if (!MODES.contains(mode)) throw ApiException.badRequest("Unknown payment mode");
        if (!"CASH".equals(mode)) required(body, "reference", "Transaction reference");
        BillPayment p = record(bill, kind, amount, mode, str(body, "reference"), str(body, "remarks"));
        bill.setPaymentMode(mode);
        bill.setTransactionNumber(cut(str(body, "reference"), 100));
        return p;
    }

    private BillPayment record(Bill bill, String kind, BigDecimal amount, String mode, String reference, String remarks) {
        BillPayment p = paymentRepo.save(BillPayment.builder().bill(bill).receiptNumber(Numbers.temporary()).kind(kind)
                .amount(amount).mode(mode).reference(cut(reference, 100)).remarks(cut(remarks, 255))
                .receivedBy(perm.currentName()).paidAt(HisClock.now()).build());
        p.setReceiptNumber(Numbers.of("REFUND".equals(kind) ? "RFND" : "RCPT", p.getId()));
        recalculate(bill);
        activity.log("BILLING", bill.getId(), switch (kind) {
            case "ADVANCE" -> "Advance received";
            case "RECEIPT" -> "Payment received";
            case "REFUND" -> "Refund paid";
            case "INSURANCE" -> "Insurer payment received";
            case "TDS" -> "TDS deducted by insurer";
            default -> "Written off";
        }, Money.rupees(amount) + (mode != null ? " by " + mode : "") + " · " + p.getReceiptNumber() + (remarks != null ? " – " + remarks : ""));
        return p;
    }

    // ── Insurance ─────────────────────────────────────────────────────────────

    /** Applies the insurer's approved total to the bill; the rest is the patient's share. */
    public void updateInsuranceShare(Admission a) {
        locks.patient(a.getPatient().getId());
        for (Bill bill : billRepo.findLiveByAdmission(a.getId())) {
            bill.setInsuranceAmount(approvedFor(a.getId()));
            recalculate(bill);
        }
    }

    /** Closes the insurer's share: what was paid, the tax it deducted, and what it refused. */
    public void settleInsurance(Long billId, BigDecimal paid, BigDecimal tds, BigDecimal disallowed, boolean recoverFromPatient, String reference) {
        Bill bill = lock(billId);
        if (Money.positive(paid)) record(bill, "INSURANCE", paid, "NEFT", reference, null);
        if (Money.positive(tds)) record(bill, "TDS", tds, null, reference, null);
        if (Money.positive(disallowed)) {
            if (recoverFromPatient) {
                bill.setInsuranceAmount(bill.getInsuranceAmount().subtract(disallowed));
                activity.log("BILLING", bill.getId(), "Disallowed amount moved to patient", Money.rupees(disallowed));
            } else {
                record(bill, "WRITE_OFF", disallowed, null, reference, "Disallowed by insurer");
            }
        }
        recalculate(bill);
    }

    private BigDecimal approvedFor(Long admissionId) {
        return insuranceRepo.findLiveByAdmission(admissionId).stream().findFirst()
                .map(InsuranceCase::getApprovedAmount).map(Money::of).orElse(Money.ZERO);
    }

    // ── Totals ────────────────────────────────────────────────────────────────

    private void recalculate(Bill bill) {
        BigDecimal subtotal = Money.ZERO, tax = Money.ZERO;
        for (BillItem i : bill.getItems()) {
            BigDecimal gross = lineGross(i);
            i.setNetAmount(gross.subtract(Money.of(i.getDiscount())).add(Money.of(i.getTax())));
            if (!i.getActive()) continue;
            subtotal = subtotal.add(gross);
            tax = tax.add(Money.of(i.getTax()));
        }
        BigDecimal discount = lineDiscounts(bill).add(Money.of(bill.getConcession())).min(subtotal);
        BigDecimal net = subtotal.subtract(discount).add(tax);

        Map<String, BigDecimal> paid = bill.getId() == null ? Map.of() : paymentRepo.findByBillIdOrderByIdAsc(bill.getId()).stream()
                .collect(Collectors.groupingBy(BillPayment::getKind, Collectors.reducing(Money.ZERO, BillPayment::getAmount, BigDecimal::add)));
        BigDecimal patientPaid = sum(paid, "ADVANCE", "RECEIPT").subtract(sum(paid, "REFUND"));
        BigDecimal insurerPaid = sum(paid, "INSURANCE", "TDS");
        BigDecimal insurance = Money.of(bill.getInsuranceAmount()).min(net);

        bill.setSubtotal(subtotal);
        bill.setTax(tax);
        bill.setDiscount(discount);
        bill.setNetAmount(net);
        bill.setPatientPayable(net.subtract(insurance));
        bill.setPatientPaid(patientPaid);
        bill.setPatientBalance(net.subtract(insurance).subtract(patientPaid));
        bill.setPaidAmount(patientPaid.add(insurerPaid));
        bill.setBalanceAmount(net.subtract(bill.getPaidAmount()).subtract(sum(paid, "WRITE_OFF")));
        if (FINALIZED.equals(bill.getStage())) bill.setInsuranceAmount(insurance);

        if (bill.getStatus() == Bill.Status.CANCELLED) return;
        bill.setStatus(FINALIZED.equals(bill.getStage()) && bill.getBalanceAmount().signum() <= 0 ? Bill.Status.PAID
                : bill.getPaidAmount().signum() > 0 ? Bill.Status.PARTIAL : Bill.Status.PENDING);
    }

    // ── Reading ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> view(Long billId) {
        Bill bill = billRepo.findById(billId).orElseThrow(() -> ApiException.notFound("Bill"));
        List<BillItem> items = new ArrayList<>(bill.getItems());
        items.sort(Comparator.comparing(BillItem::getServiceDate, Comparator.nullsLast(Comparator.naturalOrder())).thenComparing(BillItem::getId));
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("bill", bill);
        out.put("items", items);
        out.put("payments", paymentRepo.findByBillIdOrderByIdAsc(billId));
        out.put("missedCharges", missedCharges(bill));
        out.put("insuranceCase", bill.getAdmission() == null ? null
                : insuranceRepo.findLiveByAdmission(bill.getAdmission().getId()).stream().findFirst().orElse(null));
        out.put("timeline", activity.timeline("BILLING", billId));
        return out;
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /**
     * The bill, ready to be changed. Two cashiers working on the same patient take turns, so totals and
     * "already billed" checks cannot race. A cancelled bill takes no more changes or money.
     */
    private Bill lock(Long billId) {
        locks.patient(billRepo.findPatientId(billId).orElseThrow(() -> ApiException.notFound("Bill")));
        Bill bill = billRepo.findById(billId).orElseThrow(() -> ApiException.notFound("Bill"));
        if (bill.getStatus() == Bill.Status.CANCELLED) throw ApiException.conflict("The bill is cancelled");
        return bill;
    }

    private static void requireOpen(Bill bill) {
        if (!OPEN.equals(bill.getStage())) throw ApiException.conflict("The bill is finalized. Reopen it to change charges.");
    }

    private static BigDecimal positiveAmount(Map<String, Object> body) {
        BigDecimal amount = money(body, "amount");
        if (!Money.positive(amount)) throw ApiException.badRequest("Enter an amount greater than 0");
        return amount;
    }

    private static int quantity(Map<String, Object> body, int current) {
        if (id(body, "quantity") == null) return current;
        long q = id(body, "quantity");
        if (q < 1 || q > 10_000) throw ApiException.badRequest("Quantity must be at least 1");
        return (int) q;
    }

    private static List<BillItem> active(Bill bill) { return bill.getItems().stream().filter(BillItem::getActive).toList(); }

    private static BigDecimal lineGross(BillItem i) {
        return Money.of(i.getUnitCost()).multiply(BigDecimal.valueOf(i.getQuantity() == null ? 1 : i.getQuantity()));
    }

    private static BigDecimal lineDiscounts(Bill bill) {
        return active(bill).stream().map(i -> Money.of(i.getDiscount())).reduce(Money.ZERO, BigDecimal::add);
    }

    private static BigDecimal sum(Map<String, BigDecimal> paid, String... kinds) {
        return Arrays.stream(kinds).map(k -> paid.getOrDefault(k, Money.ZERO)).reduce(Money.ZERO, BigDecimal::add);
    }

    private static String key(BillItem i) { return i.getSourceType() + ":" + i.getSourceId(); }

    private static Long idOf(Appointment a) { return a == null ? null : a.getId(); }

    private static String cut(String s, int max) { return s == null || s.length() <= max ? s : s.substring(0, max); }
}
