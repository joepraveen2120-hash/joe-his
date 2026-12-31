package com.joe.his.service.reports;

import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.bloodbank.BloodDonation;
import com.joe.his.entity.bloodbank.BloodMatch;
import com.joe.his.entity.bloodbank.BloodUnit;
import com.joe.his.entity.inventory.GoodsReceiptNote;
import com.joe.his.entity.inventory.StockBatch;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.pharmacy.PharmacyOrder;
import com.joe.his.entity.pharmacy.PharmacyOrderItem;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.LabOrderRepository;
import com.joe.his.repository.PharmacyOrderRepository;
import com.joe.his.repository.RadiologyOrderRepository;
import com.joe.his.repository.billing.BillRepository;
import com.joe.his.repository.bloodbank.*;
import com.joe.his.repository.inventory.GoodsReceiptNoteRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import com.joe.his.service.billing.BillingWorklistService;
import com.joe.his.service.bloodbank.BloodGroups;
import com.joe.his.service.bloodbank.BloodRules;
import com.joe.his.service.lab.LabCatalogue;
import com.joe.his.service.reports.Report.Form;
import com.joe.his.service.reports.Report.Type;
import com.joe.his.util.HisClock;
import com.joe.his.util.Money;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.*;
import java.util.function.Predicate;
import java.util.function.ToIntFunction;
import java.util.stream.Collectors;

import static com.joe.his.service.reports.CareReports.names;
import static com.joe.his.service.reports.Maths.*;
import static com.joe.his.service.reports.Report.*;

/** What stands behind the care: laboratory and radiology, pharmacy and stock, blood bank, income. */
@Component
@RequiredArgsConstructor
class SupportReports {

    private static final Set<RadiologyOrder.Status> READ = Set.of(RadiologyOrder.Status.APPROVED, RadiologyOrder.Status.DELIVERED);
    /** Batches that end within so many days. */
    private static final int ENDS_SOON = 90;
    private static final Map<String, String> REACTIONS = names("FEVER", "Fever", "ALLERGY", "Allergy", "HAEMOLYSIS", "Burst red cells", "OVERLOAD", "Too much fluid", "LUNG", "Lung injury", "BACTERIA", "Bacteria in the bag", "OTHER", "Other");
    private static final Map<String, String> MODES = names("CASH", "Cash", "CARD", "Card", "UPI", "UPI", "BANK_TRANSFER", "Bank transfer", "NEFT", "Bank transfer", "CHEQUE", "Cheque", "ONLINE", "Online", "OTHER", "Other");

    private final LabOrderRepository labRepo;
    private final RadiologyOrderRepository scanRepo;
    private final LabCatalogue catalogue;
    private final PharmacyOrderRepository pharmacyRepo;
    private final StockBatchRepository batchRepo;
    private final InventoryItemRepository itemRepo;
    private final GoodsReceiptNoteRepository deliveryRepo;
    private final BloodDonationRepository donationRepo;
    private final BloodMatchRepository matchRepo;
    private final BloodUnitRepository unitRepo;
    private final BillRepository billRepo;
    private final BillingWorklistService billing;

    // ── Laboratory and radiology ──────────────────────────────────────────────

    Report diagnostics(Span s, Long department) {
        ToIntFunction<LabOrder> limit = catalogue.minutes();
        List<LabOrder> tests = tests(s, department), before = tests(s.before(), department);
        List<RadiologyOrder> scans = scans(s, department), scansBefore = scans(s.before(), department);
        List<LabOrder> done = tests.stream().filter(o -> o.getReleasedAt() != null).toList(), doneBefore = before.stream().filter(o -> o.getReleasedAt() != null).toList();
        List<LabOrder> critical = tests.stream().filter(o -> Boolean.TRUE.equals(o.getIsCritical())).toList();
        Report out = new Report()
                .figure("Laboratory tests", tests.size(), Type.NUMBER, before.size(), null, null)
                .figure("Results in time", inTime(done, limit), Type.PERCENT, inTime(doneBefore, limit), "UP", "From the order to the release, within the limit of the test")
                .figure("Time to a result", median(minutes(done, LabOrder::getCreatedDate, LabOrder::getReleasedAt)), Type.MINUTES, median(minutes(doneBefore, LabOrder::getCreatedDate, LabOrder::getReleasedAt)), "DOWN", "Half of the tests are faster")
                .figure("Critical results", critical.size(), Type.NUMBER, count(before, o -> Boolean.TRUE.equals(o.getIsCritical())), null, count(critical, o -> o.getCriticalAcknowledgedAt() != null) + " of them confirmed by a doctor")
                .figure("Scans", scans.size(), Type.NUMBER, scansBefore.size(), null, null)
                .figure("Time to a scan report", median(minutes(scans, RadiologyOrder::getCreatedDate, RadiologyOrder::getApprovedAt)), Type.MINUTES, median(minutes(scansBefore, RadiologyOrder::getCreatedDate, RadiologyOrder::getApprovedAt)), "DOWN", "Half of the reports are faster");
        out.wide("Tests and scans", "The day of the order.", Form.LINES, columns(of("Date", s.step()), number("Laboratory tests"), number("Scans")), s.along(tests.stream().map(o -> o.getCreatedDate().toLocalDate()).toList(), scans.stream().map(o -> o.getCreatedDate().toLocalDate()).toList()));
        out.block("Most frequent tests", null, Form.BARS, columns(text("Test"), number("Orders")), top(tests, LabOrder::getTestName, TOP));
        out.block("Most frequent scans", null, Form.BARS, columns(text("Scan"), number("Orders")), top(scans, RadiologyOrder::getProcedure, TOP));
        out.wide("Kinds of test", "In time: from the order to the release, within the limit of the test.", Form.TABLE, columns(text("Kind"), number("Orders"), number("Released"), of("Time to a result", Type.MINUTES), of("In time", Type.PERCENT)),
                groups(tests, o -> Objects.requireNonNullElse(o.getTestCategory(), "Other")).entrySet().stream().map(e -> {
                    List<LabOrder> released = e.getValue().stream().filter(o -> o.getReleasedAt() != null).toList();
                    return row(e.getKey(), (long) e.getValue().size(), (long) released.size(), median(minutes(released, LabOrder::getCreatedDate, LabOrder::getReleasedAt)), inTime(released, limit));
                }).toList());
        out.wide("Kinds of scan", "Reported: the radiologist has signed the report.", Form.TABLE, columns(text("Kind"), number("Orders"), number("Reported"), of("Time to the report", Type.MINUTES)),
                groups(scans, o -> Objects.requireNonNullElse(o.getModality(), "Other")).entrySet().stream().map(e -> row(e.getKey(), (long) e.getValue().size(), count(e.getValue(), o -> READ.contains(o.getStatus())), median(minutes(e.getValue(), RadiologyOrder::getCreatedDate, RadiologyOrder::getApprovedAt)))).toList());
        out.block("Samples sent back", "Why the laboratory could not use them.", Form.BARS, columns(text("Reason"), number("Samples")), top(tests.stream().filter(o -> o.getRejectedAt() != null).toList(), o -> Objects.requireNonNullElse(o.getRejectionReason(), "No reason written"), TOP));
        out.block("Departments", "The department of the doctor who ordered.", Form.BARS, columns(text("Department"), number("Laboratory tests")), top(tests, o -> CareReports.name(o.getDoctor() == null ? null : o.getDoctor().getDepartment()), TOP));
        return out;
    }

    private static Double inTime(List<LabOrder> done, ToIntFunction<LabOrder> limit) { return percent(count(done, o -> !o.getReleasedAt().isAfter(o.getCreatedDate().plusMinutes(limit.applyAsInt(o)))), done.size()); }

    private List<LabOrder> tests(Span s, Long department) { return labRepo.findByOrderedAtBetween(s.start(), s.end()).stream().filter(o -> s.has(o.getCreatedDate()) && from(o.getDoctor(), department)).toList(); }

    private List<RadiologyOrder> scans(Span s, Long department) { return scanRepo.findByCreatedDateBetween(s.start(), s.end()).stream().filter(o -> s.has(o.getCreatedDate()) && from(o.getReferringDoctor(), department)).toList(); }

    private static boolean from(Doctor d, Long department) { return department == null || d != null && d.getDepartment() != null && d.getDepartment().getId().equals(department); }

    // ── Pharmacy and stock ────────────────────────────────────────────────────

    Report pharmacy(Span s) {
        List<PharmacyOrder> now = given(s), then = given(s.before());
        List<StockBatch> stock = batchRepo.findAll().stream().filter(b -> "ACTIVE".equals(b.getStatus()) && b.getQuantityAvailable() != null && b.getQuantityAvailable() > 0).toList();
        LocalDate today = HisClock.today(), soon = today.plusDays(ENDS_SOON);
        List<StockBatch> ending = stock.stream().filter(b -> b.getExpiryDate() != null && !b.getExpiryDate().isAfter(soon)).sorted(Comparator.comparing(StockBatch::getExpiryDate)).toList();
        List<GoodsReceiptNote> deliveries = deliveryRepo.findAllByOrderByReceivedDateDescIdDesc().stream().filter(g -> s.has(g.getReceivedDate())).toList();
        Report out = new Report()
                .figure("Orders given out", now.size(), Type.NUMBER, then.size(), null, null)
                .figure("Value given out", value(now), Type.MONEY, value(then), null, "At the selling price")
                .figure("Time to the medicine", median(minutes(now, PharmacyOrder::getCreatedDate, PharmacyOrder::getDispensedAt)), Type.MINUTES, median(minutes(then, PharmacyOrder::getCreatedDate, PharmacyOrder::getDispensedAt)), "DOWN", "Half of the orders are faster")
                .figure("Stock today", worth(stock), Type.MONEY, null, null, "At the purchase price")
                .figure("Ends within " + ENDS_SOON + " days", worth(ending), Type.MONEY, null, null, ending.size() == 1 ? "1 batch" : ending.size() + " batches")
                .figure("To order again", itemRepo.findReorderItems().size(), Type.NUMBER, null, null, "Items at or below their limit");
        out.wide("Orders given out", null, Form.COLUMNS, columns(of("Date", s.step()), number("Orders")), s.along(now.stream().map(o -> o.getDispensedAt().toLocalDate()).toList()));
        Map<String, List<PharmacyOrderItem>> medicines = groups(now.stream().flatMap(o -> o.getItems().stream()).filter(i -> i.getQuantityDispensed() != null && i.getQuantityDispensed() > 0).toList(), PharmacyOrderItem::getMedicineName);
        out.block("Most used medicines", "Pieces given out.", Form.BARS, columns(text("Medicine"), number("Pieces"), of("Value", Type.MONEY)), medicines.entrySet().stream().map(e -> row(e.getKey(), e.getValue().stream().mapToLong(PharmacyOrderItem::getQuantityDispensed).sum(), worthOf(e.getValue())))
                .sorted(Comparator.comparing((List<Object> r) -> (Long) r.get(1)).reversed()).limit(TOP).toList());
        out.block("Highest value", "Selling price of what was given out.", Form.BARS, columns(text("Medicine"), of("Value", Type.MONEY), number("Pieces")), medicines.entrySet().stream().map(e -> row(e.getKey(), worthOf(e.getValue()), e.getValue().stream().mapToLong(PharmacyOrderItem::getQuantityDispensed).sum()))
                .sorted(Comparator.comparing((List<Object> r) -> (BigDecimal) r.get(1)).reversed()).limit(TOP).toList());
        out.wide("Batches that end soon", "Use these first, or send them back to the vendor.", Form.TABLE, columns(text("Item"), text("Batch"), of("Ends", Type.DAY), number("Left"), of("Purchase value", Type.MONEY)),
                ending.stream().limit(25).map(b -> row(b.getItem().getItemName(), b.getBatchNumber(), b.getExpiryDate(), b.getQuantityAvailable().longValue(), worth(List.of(b)))).toList());
        out.wide("Vendors", "Goods that came in this period.", Form.TABLE, columns(text("Vendor"), number("GRNs"), number("Accepted"), number("Sent back")), groups(deliveries, g -> g.getVendor() == null ? "Not recorded" : g.getVendor().getVendorName()).entrySet().stream().map(e -> row(e.getKey(), (long) e.getValue().size(),
                e.getValue().stream().mapToLong(g -> Objects.requireNonNullElse(g.getAcceptedQuantity(), 0)).sum(), e.getValue().stream().mapToLong(g -> Objects.requireNonNullElse(g.getRejectedQuantity(), 0)).sum())).toList());
        return out;
    }

    private List<PharmacyOrder> given(Span s) { return pharmacyRepo.findByDispensedAtBetweenOrderById(s.start(), s.end()).stream().filter(o -> o.getStatus() == PharmacyOrder.Status.DISPENSED && s.has(o.getDispensedAt())).toList(); }

    private static BigDecimal value(List<PharmacyOrder> orders) { return worthOf(orders.stream().flatMap(o -> o.getItems().stream()).toList()); }

    private static BigDecimal worthOf(List<PharmacyOrderItem> items) {
        return items.stream().filter(i -> i.getUnitPrice() != null && i.getQuantityDispensed() != null).map(i -> i.getUnitPrice().multiply(BigDecimal.valueOf(i.getQuantityDispensed()))).reduce(Money.ZERO, BigDecimal::add);
    }

    private static BigDecimal worth(List<StockBatch> batches) { return batches.stream().map(b -> Money.of(b.getPurchaseCost()).multiply(BigDecimal.valueOf(b.getQuantityAvailable()))).reduce(Money.ZERO, BigDecimal::add); }

    // ── Blood bank ────────────────────────────────────────────────────────────

    Report bloodBank(Span s) {
        List<BloodDonation> visits = donationRepo.findByCheckedAtBetweenOrderByCheckedAtDescIdDesc(s.start(), s.end()), taken = visits.stream().filter(d -> d.getTakenAt() != null).toList();
        List<BloodDonation> takenBefore = donationRepo.findByCheckedAtBetweenOrderByCheckedAtDescIdDesc(s.before().start(), s.before().end()).stream().filter(d -> d.getTakenAt() != null).toList();
        List<BloodMatch> out = out(s), outBefore = out(s.before()), given = out.stream().filter(m -> m.getStartedAt() != null).toList(), givenBefore = outBefore.stream().filter(m -> m.getStartedAt() != null).toList();
        List<BloodUnit> lost = unitRepo.findByDiscardedAtBetweenOrderByDiscardedAtDescIdDesc(s.start(), s.end()), lostBefore = unitRepo.findByDiscardedAtBetweenOrderByDiscardedAtDescIdDesc(s.before().start(), s.before().end());
        List<BloodMatch> reactions = given.stream().filter(m -> m.getReactionAt() != null).toList();
        List<BloodUnit> free = unitRepo.findByStatusInOrderByExpiresAtAscIdAsc(Set.of(BloodUnit.Status.AVAILABLE)).stream().filter(u -> u.getExpiresAt().isAfter(HisClock.now())).toList();
        Report r = new Report()
                .figure("Donations", taken.size(), Type.NUMBER, takenBefore.size(), "UP", null)
                .figure("Voluntary donations", percent(count(taken, d -> "VOLUNTARY".equals(d.getKind())), taken.size()), Type.PERCENT, percent(count(takenBefore, d -> "VOLUNTARY".equals(d.getKind())), takenBefore.size()), "UP", "Not as a replacement for a patient")
                .figure("Units handed out", out.size(), Type.NUMBER, outBefore.size(), null, null)
                .figure("Units given", given.size(), Type.NUMBER, givenBefore.size(), null, null)
                .figure("Units thrown away", lost.size(), Type.NUMBER, lostBefore.size(), "DOWN", null)
                .figure("Reactions", reactions.size(), Type.NUMBER, count(givenBefore, m -> m.getReactionAt() != null), "DOWN", "Of the units given");
        r.wide("Donations and units", null, Form.LINES, columns(of("Date", s.step()), number("Donations"), number("Units handed out")), s.along(taken.stream().map(d -> d.getTakenAt().toLocalDate()).toList(), out.stream().map(m -> m.getIssuedAt().toLocalDate()).toList()));
        r.wide("Blood groups", "In stock: units that are free now.", Form.TABLE, columns(text("Group"), number("Donations"), number("Handed out"), number("In stock now"), number("Red cells in stock")), BloodGroups.ALL.stream().map(g -> row(g, count(taken, d -> g.equals(d.getDonor().getBloodGroup())), count(out, m -> g.equals(m.getUnit().getBloodGroup())),
                count(free, u -> g.equals(u.getBloodGroup())), count(free, u -> g.equals(u.getBloodGroup()) && "RED_CELLS".equals(u.getComponent())))).toList());
        r.block("What was given", null, Form.BARS, columns(text("Kind"), number("Units")), top(given, m -> label(m.getUnit().getComponent()), TOP));
        r.block("Why units were thrown away", null, Form.BARS, columns(text("Reason"), number("Units")), top(lost, BloodUnit::getDiscardReason, TOP));
        r.block("Why donors were sent away", null, Form.BARS, columns(text("Reason"), number("Donors")), top(visits.stream().filter(d -> d.getStatus() == BloodDonation.Status.REFUSED && d.getRefuseReason() != null).flatMap(d -> Arrays.stream(d.getRefuseReason().split("; "))).map(x -> Character.toUpperCase(x.charAt(0)) + x.substring(1)).toList(), x -> x, TOP));
        r.block("Reactions", null, Form.BARS, columns(text("Kind"), number("Units")), top(reactions, m -> REACTIONS.getOrDefault(m.getReaction(), "Other"), TOP));
        return r;
    }

    private List<BloodMatch> out(Span s) { return matchRepo.findByIssuedAtBetweenOrderByIssuedAtDescIdDesc(s.start(), s.end()).stream().filter(m -> m.getStatus() != BloodMatch.Status.RETURNED).toList(); }

    private static String label(String component) {
        String text = BloodRules.Component.of(component).label;
        return Character.toUpperCase(text.charAt(0)) + text.substring(1);
    }

    // ── Income ────────────────────────────────────────────────────────────────

    Report income(Span s) {
        Map<String, Object> now = billing.summary(s.from(), s.to()), then = billing.summary(s.before().from(), s.before().to());
        List<Bill> bills = bills(s), billsBefore = bills(s.before());
        Report out = new Report()
                .figure("Billed", sum(now, "byCategory"), Type.MONEY, sum(then, "byCategory"), "UP", "Services of this period on a bill")
                .figure("Received", (Number) now.get("collected"), Type.MONEY, (Number) then.get("collected"), "UP", "From patients and insurers, less refunds")
                .figure("Discounts", total(bills, b -> true, true), Type.MONEY, total(billsBefore, b -> true, true), "DOWN", "Concessions on the bills of this period")
                .figure("Patients owe", (Number) now.get("patientDues"), Type.MONEY, null, null, "Today, on finished bills")
                .figure("Insurers owe", (Number) now.get("insurerDues"), Type.MONEY, null, null, "Today, on finished bills")
                .figure("Deposits held", (Number) now.get("advancesHeld"), Type.MONEY, null, null, "Today, for patients who are still here");
        Map<LocalDate, BigDecimal> received = list(now, "byDay").stream().collect(Collectors.toMap(m -> (LocalDate) m.get("date"), m -> (BigDecimal) m.get("amount")));
        out.wide("Received", "In rupees.", Form.COLUMNS, columns(of("Date", s.step()), of("Received", Type.MONEY)), s.sums(new ArrayList<>(received.entrySet()), Map.Entry::getKey, e -> e.getValue().longValue()));
        out.block("Billed for", "Services of this period by their kind.", Form.BARS, columns(text("Kind"), of("Billed", Type.MONEY)), pairs(now, "byCategory"));
        out.block("Departments", "The department that did the work.", Form.BARS, columns(text("Department"), of("Billed", Type.MONEY)), pairs(now, "byDepartment"));
        out.block("How it was paid", null, Form.BARS, columns(text("Way"), of("Received", Type.MONEY), number("Payments")), list(now, "byMode").stream().map(m -> row(MODES.getOrDefault(String.valueOf(m.get("name")), CareReports.words(String.valueOf(m.get("name")))), m.get("amount"), ((Number) m.get("count")).longValue())).toList());
        out.block("Who pays", "Bills of this period by the payer named on them.", Form.BARS, columns(text("Payer"), of("Bills", Type.MONEY), number("Number of bills")), groups(bills, b -> b.getAdmission() == null ? "Outpatients" : Objects.requireNonNullElse(b.getPayer(), "Cash")).entrySet().stream()
                .map(e -> row(e.getKey(), total(e.getValue(), b -> true, false), (long) e.getValue().size())).sorted(Comparator.comparing((List<Object> r) -> (BigDecimal) r.get(1)).reversed()).toList());
        return out;
    }

    private List<Bill> bills(Span s) { return billRepo.findBetween(s.start(), s.end()).stream().filter(b -> b.getStatus() != Bill.Status.CANCELLED && s.has(b.getBillDate())).toList(); }

    private static BigDecimal total(List<Bill> bills, Predicate<Bill> which, boolean concession) { return bills.stream().filter(which).map(b -> Money.of(concession ? b.getConcession() : b.getNetAmount())).reduce(Money.ZERO, BigDecimal::add); }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> list(Map<String, Object> summary, String key) { return (List<Map<String, Object>>) summary.get(key); }

    private static List<List<Object>> pairs(Map<String, Object> summary, String key) { return list(summary, key).stream().limit(12).map(m -> row(m.get("name"), m.get("amount"))).toList(); }

    private static BigDecimal sum(Map<String, Object> summary, String key) { return list(summary, key).stream().map(m -> (BigDecimal) m.get("amount")).reduce(Money.ZERO, BigDecimal::add); }
}
