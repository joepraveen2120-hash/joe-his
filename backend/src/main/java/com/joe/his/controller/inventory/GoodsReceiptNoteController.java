package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.GoodsReceiptNote;
import com.joe.his.entity.inventory.PurchaseOrder;
import com.joe.his.entity.inventory.StockBatch;
import com.joe.his.repository.inventory.GoodsReceiptNoteRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.PurchaseOrderRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import com.joe.his.repository.inventory.VendorRepository;
import com.joe.his.service.Batches;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.Stock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/inventory/grn")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class GoodsReceiptNoteController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM yyyy", Locale.ENGLISH);

    private final GoodsReceiptNoteRepository repo;
    private final RecordNumbers numbers;
    private final VendorRepository vendorRepo;
    private final PurchaseOrderRepository poRepo;
    private final InventoryItemRepository itemRepo;
    private final StockBatchRepository batchRepo;
    private final Stock stock;
    private final Batches batches;

    @GetMapping
    public List<GoodsReceiptNote> getAll() { return repo.findAllByOrderByReceivedDateDescIdDesc(); }

    /**
     * Adds the accepted goods to the stock and to the list of batches. If their batch was entered before the receipt, it is in the stock already.
     * Only the user knows whether these are the same goods or another delivery, so without sameGoods in the body the answer is that question.
     * If the batch is on the list with another expiry date, the answer asks for a look at the goods, until expiryChecked is sent.
     * The purchase order is received as soon as its whole quantity has come.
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
        if (body.get("batchNumber") instanceof String number && !number.isBlank()) grn.setBatchNumber(number.strip());
        if (body.get("expiryDate") != null) grn.setExpiryDate(LocalDate.parse(body.get("expiryDate").toString()));
        if (body.get("manufacturingDate") != null) grn.setManufacturingDate(LocalDate.parse(body.get("manufacturingDate").toString()));
        grn.setReceivedQuantity(body.get("receivedQuantity") != null ? Integer.valueOf(body.get("receivedQuantity").toString()) : 0);
        grn.setAcceptedQuantity(body.get("acceptedQuantity") != null ? Integer.valueOf(body.get("acceptedQuantity").toString()) : 0);
        grn.setRejectedQuantity(body.get("rejectedQuantity") != null ? Integer.valueOf(body.get("rejectedQuantity").toString()) : 0);
        grn.setRemarks((String) body.get("remarks"));
        grn.setStatus("ACCEPTED");
        int change = 0;
        List<StockBatch> same = List.of();
        if (grn.getItem() != null) {
            stock.lock(grn.getItem());
            List<StockBatch> open = grn.getBatchNumber() == null ? List.of() : batchRepo.findWithoutReceipt(grn.getItem().getId(), grn.getBatchNumber());
            Object sameGoods = body.get("sameGoods");
            if (!open.isEmpty() && sameGoods == null)
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("question", "sameGoods", "message",
                        "Batch " + grn.getBatchNumber() + " is already in the stock with a quantity of " + open.stream().mapToInt(StockBatch::getWithoutReceipt).sum()
                        + ", entered without a goods receipt. Are these the same goods?"));
            if (open.isEmpty() && Boolean.TRUE.equals(sameGoods))
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("message", "Another goods receipt for this batch was saved in the meantime. Please check the list first."));
            Optional<StockBatch> other = grn.getAcceptedQuantity() == 0 || Boolean.TRUE.equals(body.get("expiryChecked")) ? Optional.empty() : batches.withOtherExpiry(grn);
            if (other.isPresent())
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("question", "expiry", "message",
                        "Batch " + grn.getBatchNumber() + " is on the list with the expiry date " + DAY.format(other.get().getExpiryDate()) + ", not " + DAY.format(grn.getExpiryDate()) + ". Please look at the goods again."));
            if (Boolean.TRUE.equals(sameGoods)) same = open;
            change = grn.getAcceptedQuantity() - takeOff(same, Math.max(grn.getReceivedQuantity(), grn.getAcceptedQuantity()));
            stock.change(grn.getItem(), change).filter(med -> grn.getAcceptedQuantity() > 0).ifPresent(med -> {
                if (grn.getBatchNumber() != null) med.setBatchNumber(grn.getBatchNumber());
                if (grn.getExpiryDate() != null) med.setExpiryDate(grn.getExpiryDate());
            });
        }
        PurchaseOrder order = grn.getPurchaseOrder();
        if (order != null && order.getQuantity() != null && repo.acceptedFor(order.getId()) + grn.getAcceptedQuantity() >= order.getQuantity())
            order.setStatus("RECEIVED");
        GoodsReceiptNote saved = numbers.save(RecordNumbers.Kind.GOODS_RECEIPT, grn, GoodsReceiptNote::setGrnNumber, repo);
        batches.add(saved, change, same);
        return ResponseEntity.ok(saved);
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
