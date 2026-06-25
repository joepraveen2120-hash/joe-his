package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.GoodsReceiptNote;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.inventory.GoodsReceiptNoteRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.PurchaseOrderRepository;
import com.joe.his.repository.inventory.VendorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/grn")
@RequiredArgsConstructor
public class GoodsReceiptNoteController {

    private final GoodsReceiptNoteRepository repo;
    private final VendorRepository vendorRepo;
    private final PurchaseOrderRepository poRepo;
    private final InventoryItemRepository itemRepo;
    private final MedicineRepository medicineRepo;

    @GetMapping
    public List<GoodsReceiptNote> getAll() { return repo.findAllByOrderByReceivedDateDesc(); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        GoodsReceiptNote grn = new GoodsReceiptNote();
        grn.setGrnNumber("GRN" + LocalDate.now().toString().replace("-", "") +
                String.format("%04d", repo.count() + 1));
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
        GoodsReceiptNote saved = repo.save(grn);
        // Auto-update item stock
        if (saved.getItem() != null && saved.getAcceptedQuantity() != null && saved.getAcceptedQuantity() > 0) {
            saved.getItem().setCurrentStock(
                (saved.getItem().getCurrentStock() == null ? 0 : saved.getItem().getCurrentStock())
                + saved.getAcceptedQuantity());
            itemRepo.save(saved.getItem());
            // Mirror to Medicine master if this is a medicine item
            if ("Medicine".equalsIgnoreCase(saved.getItem().getCategory())) {
                final int accepted = saved.getAcceptedQuantity();
                medicineRepo.findByMedicineCode(saved.getItem().getItemCode()).ifPresent(med -> {
                    med.setStock((med.getStock() == null ? 0 : med.getStock()) + accepted);
                    if (saved.getBatchNumber() != null) med.setBatchNumber(saved.getBatchNumber());
                    if (saved.getExpiryDate() != null) med.setExpiryDate(saved.getExpiryDate());
                    medicineRepo.save(med);
                });
            }
        }
        return ResponseEntity.ok(saved);
    }
}
