package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.StockBatch;
import com.joe.his.repository.inventory.GoodsReceiptNoteRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import com.joe.his.service.Stock;
import lombok.RequiredArgsConstructor;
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

    private final StockBatchRepository repo;
    private final InventoryItemRepository itemRepo;
    private final GoodsReceiptNoteRepository grnRepo;
    private final Stock stock;

    @GetMapping
    public List<StockBatch> getAll() { return repo.findAll(); }

    @GetMapping("/item/{itemId}")
    public List<StockBatch> getByItem(@PathVariable Long itemId) { return repo.findByItemId(itemId); }

    @GetMapping("/expiring")
    public List<StockBatch> getExpiring(@RequestParam(defaultValue = "90") int days) {
        return repo.findExpiringBefore(LocalDate.now().plusDays(days));
    }

    /** Adds the batch to the stock, unless a goods receipt of the same batch already did. {@link GoodsReceiptNoteController} takes care of a receipt that comes later. */
    @PostMapping
    @PreAuthorize(CREATE)
    @Transactional
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        StockBatch batch = new StockBatch();
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(batch::setItem);
        batch.setBatchNumber((String) body.get("batchNumber"));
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
            if (batch.getBatchNumber() == null || !grnRepo.received(batch.getItem().getId(), batch.getBatchNumber())) {
                stock.change(batch.getItem(), qty);
                batch.setWithoutReceipt(qty);
            }
        }
        return ResponseEntity.ok(repo.save(batch));
    }
}
