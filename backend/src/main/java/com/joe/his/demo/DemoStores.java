package com.joe.his.demo;

import com.joe.his.controller.MedicineController;
import com.joe.his.entity.inventory.*;
import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.util.HisClock;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Purchases and issues of the main store, and the state in which pharmacy and notifications are left. */
@Component
@RequiredArgsConstructor
class DemoStores {

    /** item | quantity | department | priority | days ago | how far: PENDING, APPROVED, SENT, RECEIVED */
    private static final List<String> PURCHASES = List.of(
            "LAB-CBC|10|Pathology|NORMAL|52|RECEIVED", "SUR-GLV75|1000|Main Store|NORMAL|44|RECEIVED", "IMP-DES|6|Cardiology|HIGH|31|RECEIVED", "ICU-CVC|15|Medical ICU|NORMAL|24|RECEIVED",
            "HSK-SAN|150|Housekeeping|NORMAL|18|RECEIVED", "LAB-TROP|50|Pathology|HIGH|9|RECEIVED", "IMP-BIP|4|Orthopaedics|HIGH|5|SENT", "SUR-DRAPE|100|Operation Theatre|HIGH|3|SENT",
            "LAB-DENG|60|Pathology|URGENT|1|APPROVED", "ICU-VCIR|20|Medical ICU|NORMAL|0|PENDING");
    /** item | quantity | department | days ago */
    private static final List<String> ISSUES = List.of("SUR-GLV75|200|Operation Theatre|14", "SUR-SUT20|24|Operation Theatre|14", "ICU-CVC|4|Medical ICU|11", "SUR-GAUZE|80|General Ward – Male|8",
            "LAB-TROP|10|Pathology|6", "HSK-SAN|30|Housekeeping|5", "ICU-VCIR|6|Medical ICU|3", "SUR-GLV75|150|Emergency Observation|2", "IMP-TKR|1|Operation Theatre|1");
    private static final String STOREKEEPER = "Store Keeper";

    private final DemoStore store;
    private final MedicineController medicines;
    private final MedicineRepository medicineRepo;
    private final EntityManager em;

    void plan(DemoRun run) {
        LocalDate today = run.now.toLocalDate();
        for (Row r : PURCHASES.stream().map(Row::of).toList()) {
            LocalDateTime asked = today.minusDays(r.whole(4)).atTime(10, 15);
            int stage = List.of("PENDING", "APPROVED", "SENT", "RECEIVED").indexOf(r.text(5));
            run.at(asked, run.admin, "purchase " + r.text(0), () -> {
                PurchaseRequisition pr = store.save(new PurchaseRequisition(), "prNumber", run.compactNumber("PR", HisClock.today()), "requestDate", HisClock.today(), "department", r.text(2),
                        "requestedBy", STOREKEEPER, "item", item(run, r), "quantity", r.whole(1), "priority", r.text(3), "status", stage == 0 ? "PENDING" : stage == 1 ? "APPROVED" : "ORDERED");
                if (stage >= 2) run.at(asked.plusHours(5), run.admin, "order " + r.text(0), () -> order(run, r, pr.getId(), stage == 3));
            });
        }
        for (Row r : ISSUES.stream().map(Row::of).toList())
            run.at(today.minusDays(r.whole(3)).atTime(9, 40), run.admin, "issue " + r.text(0), () -> {
                InventoryItem item = item(run, r);
                item.setCurrentStock(Math.max(0, item.getCurrentStock() - r.whole(1)));
                store.save(new StockIssue(), "issueNumber", run.compactNumber("ISS", HisClock.today()), "department", r.text(2), "item", item, "quantity", r.whole(1),
                        "issueDate", HisClock.today(), "issuedBy", STOREKEEPER, "status", "ISSUED");
            });
    }

    private InventoryItem item(DemoRun run, Row r) { return store.find(InventoryItem.class, run.id("item", r.text(0))); }

    private void order(DemoRun run, Row r, Long requisitionId, boolean received) {
        String vendor = null;
        int rate = 0;
        for (var i : run.masters.get("items"))
            if (i.get(0).asText().equals(r.text(0))) { rate = i.get(6).asInt(); vendor = i.get(7).asText(); }
        BigDecimal total = BigDecimal.valueOf((long) rate * r.whole(1)).multiply(new BigDecimal("1.12")).setScale(2, RoundingMode.HALF_UP);
        PurchaseOrder po = store.save(new PurchaseOrder(), "poNumber", run.compactNumber("PO", HisClock.today()), "vendor", store.ref(Vendor.class, run.id("vendor", vendor)),
                "purchaseRequisition", store.ref(PurchaseRequisition.class, requisitionId), "poDate", HisClock.today(), "expectedDeliveryDate", HisClock.today().plusDays(5), "item", item(run, r),
                "quantity", r.whole(1), "rate", BigDecimal.valueOf(rate), "taxPercent", new BigDecimal(12), "discountPercent", BigDecimal.ZERO, "totalAmount", total, "status", received ? "RECEIVED" : "SENT");
        if (!received) return;
        run.at(HisClock.now().plusDays(4), run.admin, "receive " + r.text(0), () -> {
            InventoryItem item = item(run, r);
            item.setCurrentStock(item.getCurrentStock() + r.whole(1));
            GoodsReceiptNote came = store.save(new GoodsReceiptNote(), "grnNumber", run.compactNumber("GRN", HisClock.today()), "vendor", store.ref(PurchaseOrder.class, po.getId()).getVendor(),
                    "purchaseOrder", store.ref(PurchaseOrder.class, po.getId()), "receivedDate", HisClock.today(), "item", item, "batchNumber", "BT" + run.between(10000, 99999),
                    "expiryDate", HisClock.today().plusMonths(run.between(14, 30)), "manufacturingDate", HisClock.today().minusMonths(2), "receivedQuantity", r.whole(1),
                    "acceptedQuantity", r.whole(1), "rejectedQuantity", 0, "status", "ACCEPTED");
            store.save(new StockBatch(), "item", item, "batchNumber", came.getBatchNumber(), "expiryDate", came.getExpiryDate(), "manufacturingDate", came.getManufacturingDate(),
                    "purchaseCost", po.getRate(), "quantityAvailable", r.whole(1), "quantityReserved", 0, "quantityIssued", 0, "withoutReceipt", 0, "status", "ACTIVE");
        });
    }

    /** Runs after the last event: a few medicines are running out or expire soon, and only the news of the last day is unread. */
    void finish(DemoRun run) {
        int n = 0;
        for (Medicine m : medicineRepo.findAll()) {
            int level = m.getReorderLevel() == null ? 20 : m.getReorderLevel();
            n++;
            if (n % 29 == 0) m.setStock(Math.max(1, level / 3));
            else if (m.getStock() < level * 2) m.setStock(level * 4);
            if (n % 37 == 0) m.setExpiryDate(run.now.toLocalDate().plusDays(18 + n % 20));
        }
        em.flush();
        medicines.syncToInventory();
        em.createQuery("UPDATE Notification n SET n.read = true WHERE n.createdAt < :yesterday").setParameter("yesterday", run.now.minusDays(1)).executeUpdate();
    }
}
