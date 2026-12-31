package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.ConsumptionRecord;
import com.joe.his.entity.inventory.GoodsReceiptNote;
import com.joe.his.entity.inventory.StockBatch;
import com.joe.his.repository.inventory.ConsumptionRecordRepository;
import com.joe.his.repository.inventory.GoodsReceiptNoteRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import com.joe.his.service.Batches;
import com.joe.his.service.Stock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/batches")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class StockBatchController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT', 'PHARMACY_EDIT')";

    private final StockBatchRepository repo;
    private final InventoryItemRepository itemRepo;
    private final GoodsReceiptNoteRepository grnRepo;
    private final Stock stock;
    private final ConsumptionRecordRepository usedRepo;
    private final Batches batches;

    @GetMapping
    public List<StockBatch> getAll() { return repo.findAll(); }

    @GetMapping("/item/{itemId}")
    public List<StockBatch> getByItem(@PathVariable Long itemId) { return repo.findByItemIdOrderById(itemId); }

    @GetMapping("/expiring")
    public List<StockBatch> getExpiring(@RequestParam(defaultValue = "90") int days) {
        return repo.findExpiringBefore(LocalDate.now().plusDays(days));
    }

    /** Deliveries that are not on this list, because they were saved before a delivery wrote itself on it. */
    @GetMapping("/missing")
    public List<GoodsReceiptNote> getMissing() { return grnRepo.findNotOnTheList(); }

    /** Puts them on the list. The stock stays as it is: it has them since they came. */
    @PostMapping("/missing")
    @PreAuthorize(CREATE)
    @Transactional
    public Map<String, Integer> addMissing() { return Map.of("added", batches.addMissing()); }

    /**
     * Adds a batch that came without a goods receipt to the stock and to the list. {@link GoodsReceiptNoteController} takes care of a receipt that comes later.
     * Goods with a receipt are on the list already; if not, because the receipt is an old one, they are only written on it: the stock has them.
     */
    @PostMapping
    @PreAuthorize(CREATE)
    @Transactional
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        StockBatch batch = new StockBatch();
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(batch::setItem);
        if (!(body.get("batchNumber") instanceof String number) || number.isBlank()) return ResponseEntity.badRequest().body(Map.of("message", "Enter the number of the batch"));
        batch.setBatchNumber(number.strip());
        if (body.get("manufacturingDate") != null) batch.setManufacturingDate(LocalDate.parse(body.get("manufacturingDate").toString()));
        if (body.get("expiryDate") != null) batch.setExpiryDate(LocalDate.parse(body.get("expiryDate").toString()));
        if (body.get("purchaseCost") != null) batch.setPurchaseCost(new BigDecimal(body.get("purchaseCost").toString()));
        if (body.get("sellingCost") != null) batch.setSellingCost(new BigDecimal(body.get("sellingCost").toString()));
        int qty = body.get("quantityAvailable") != null ? Integer.valueOf(body.get("quantityAvailable").toString()) : 0;
        batch.setQuantityAvailable(qty);
        batch.setQuantityReserved(0);
        batch.setQuantityIssued(0);
        batch.setWithoutReceipt(0);
        batch.setStatus("ACTIVE");
        // Issuing and dispensing do not lower the batch quantities, so the stock is not their sum: add only what is new
        if (batch.getItem() != null) {
            stock.lock(batch.getItem());
            if (!grnRepo.received(batch.getItem().getId(), batch.getBatchNumber())) {
                stock.change(batch.getItem(), qty);
                batch.setWithoutReceipt(qty);
            } else if (!repo.findOpen(batch.getItem().getId(), batch.getBatchNumber()).isEmpty()) {
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Batch " + batch.getBatchNumber() + " is on the list already, from a GRN. If more of it has come, save another GRN."));
            }
        }
        return ResponseEntity.ok(repo.save(batch));
    }

    /**
     * What is left of a batch leaves the stock, usually because it has expired; after this the batch is closed.
     * quantity is what was still there and may be 0: issuing and dispensing do not lower the batch quantities.
     */
    @PostMapping("/{id}/take-out")
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> takeOut(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return repo.findById(id).map(batch -> {
            stock.lock(batch.getItem());
            if (!"ACTIVE".equals(batch.getStatus()))
                return ResponseEntity.badRequest().body(Map.of("message", "This batch is not in the stock any more"));
            int left = body.get("quantity") != null ? Integer.parseInt(body.get("quantity").toString()) : 0;
            if (left < 0) return ResponseEntity.badRequest().body(Map.of("message", "The quantity cannot be below 0"));
            if (left > 0) {
                ConsumptionRecord out = new ConsumptionRecord();
                out.setConsumptionDate(LocalDate.now());
                out.setItem(batch.getItem());
                out.setQuantityUsed(left);
                out.setConsumptionType("EXPIRED");
                out.setRemarks("Batch " + batch.getBatchNumber() + (body.get("remarks") != null ? ": " + body.get("remarks") : ""));
                usedRepo.save(out);
                stock.change(batch.getItem(), -left);
            }
            batch.setQuantityAvailable(0);
            batch.setStatus("EXPIRED");
            return ResponseEntity.ok(repo.save(batch));
        }).orElse(ResponseEntity.notFound().build());
    }
}
