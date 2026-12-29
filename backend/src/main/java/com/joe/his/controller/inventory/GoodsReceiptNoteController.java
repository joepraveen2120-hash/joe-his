package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.GoodsReceiptNote;
import com.joe.his.entity.inventory.StockBatch;
import com.joe.his.repository.inventory.GoodsReceiptNoteRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.PurchaseOrderRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import com.joe.his.repository.inventory.VendorRepository;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.Stock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/grn")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class GoodsReceiptNoteController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";

    private final GoodsReceiptNoteRepository repo;
    private final RecordNumbers numbers;
    private final VendorRepository vendorRepo;
    private final PurchaseOrderRepository poRepo;
    private final InventoryItemRepository itemRepo;
    private final StockBatchRepository batchRepo;
    private final Stock stock;

    @GetMapping
    public List<GoodsReceiptNote> getAll() { return repo.findAllByOrderByReceivedDateDesc(); }

    /**
     * Adds the accepted goods to the stock. If their batch was entered before the receipt, it is in the stock already. Only the user knows
     * whether these are the same goods or another delivery, so without sameGoods in the body the answer is that question.
     */
    @PostMapping
    @PreAuthorize(CREATE)
    @Transactional
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        GoodsReceiptNote grn = new GoodsReceiptNote();
        grn.setReceivedDate(LocalDate.now());
        if (body.get("vendorId") != null)
            vendorRepo.findById(Long.valueOf(body.get("vendorId").toString())).ifPresent(grn::setVendor);
        if (body.get("poId") != null)
            poRepo.findById(Long.valueOf(body.get("poId").toString())).ifPresent(grn::setPurchaseOrder);
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(grn::setItem);
        grn.setBatchNumber((String) body.get("batchNumber"));
        if (body.get("expiryDate") != null) grn.setExpiryDate(LocalDate.parse(body.get("expiryDate").toString()));
        if (body.get("manufacturingDate") != null) grn.setManufacturingDate(LocalDate.parse(body.get("manufacturingDate").toString()));
        grn.setReceivedQuantity(body.get("receivedQuantity") != null ? Integer.valueOf(body.get("receivedQuantity").toString()) : 0);
        grn.setAcceptedQuantity(body.get("acceptedQuantity") != null ? Integer.valueOf(body.get("acceptedQuantity").toString()) : 0);
        grn.setRejectedQuantity(body.get("rejectedQuantity") != null ? Integer.valueOf(body.get("rejectedQuantity").toString()) : 0);
        grn.setRemarks((String) body.get("remarks"));
        grn.setStatus("ACCEPTED");
        // Auto-update item stock
        if (grn.getItem() != null) {
            stock.lock(grn.getItem());
            List<StockBatch> open = grn.getBatchNumber() == null ? List.of() : batchRepo.findWithoutReceipt(grn.getItem().getId(), grn.getBatchNumber());
            Object sameGoods = body.get("sameGoods");
            if (!open.isEmpty() && sameGoods == null)
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("question", "sameGoods", "message",
                        "Batch " + grn.getBatchNumber().strip() + " is already in the stock with a quantity of " + open.stream().mapToInt(StockBatch::getWithoutReceipt).sum()
                        + ", entered without a goods receipt. Are these the same goods?"));
            if (open.isEmpty() && Boolean.TRUE.equals(sameGoods))
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Another goods receipt for this batch was saved in the meantime. Please check the list first."));
            int counted = Boolean.TRUE.equals(sameGoods) ? takeOff(open, Math.max(grn.getReceivedQuantity(), grn.getAcceptedQuantity())) : 0;
            stock.change(grn.getItem(), grn.getAcceptedQuantity() - counted).filter(med -> grn.getAcceptedQuantity() > 0).ifPresent(med -> {
                if (grn.getBatchNumber() != null) med.setBatchNumber(grn.getBatchNumber());
                if (grn.getExpiryDate() != null) med.setExpiryDate(grn.getExpiryDate());
            });
        }
        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.GOODS_RECEIPT, grn, GoodsReceiptNote::setGrnNumber, repo));
    }

    /** The delivered goods now have a receipt. @return how much of them the batches had put into the stock already */
    private static int takeOff(List<StockBatch> batches, int delivered) {
        int left = delivered;
        for (StockBatch batch : batches) {
            int part = Math.min(left, batch.getWithoutReceipt());
            batch.setWithoutReceipt(batch.getWithoutReceipt() - part);
            left -= part;
        }
        return delivered - left;
    }
}
