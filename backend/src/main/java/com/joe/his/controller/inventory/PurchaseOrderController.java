package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.PurchaseOrder;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.PurchaseOrderRepository;
import com.joe.his.repository.inventory.PurchaseRequisitionRepository;
import com.joe.his.repository.inventory.VendorRepository;
import com.joe.his.service.RecordNumbers;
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
@RequestMapping("/api/inventory/purchase-orders")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class PurchaseOrderController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT', 'PHARMACY_EDIT')";

    private final PurchaseOrderRepository repo;
    private final RecordNumbers numbers;
    private final VendorRepository vendorRepo;
    private final InventoryItemRepository itemRepo;
    private final PurchaseRequisitionRepository prRepo;

    @GetMapping
    public List<PurchaseOrder> getAll() { return repo.findAllByOrderByPoDateDescIdDesc(); }

    /** An order made from a request finishes that request. */
    @PostMapping
    @PreAuthorize(CREATE)
    @Transactional
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        PurchaseOrder po = new PurchaseOrder();
        po.setPoDate(LocalDate.now());
        if (body.get("vendorId") != null)
            vendorRepo.findById(Long.valueOf(body.get("vendorId").toString())).ifPresent(po::setVendor);
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(po::setItem);
        if (body.get("prId") != null)
            prRepo.findById(Long.valueOf(body.get("prId").toString())).ifPresent(pr -> {
                po.setPurchaseRequisition(pr);
                pr.setStatus("ORDERED");
            });
        if (body.get("expectedDeliveryDate") != null)
            po.setExpectedDeliveryDate(LocalDate.parse(body.get("expectedDeliveryDate").toString()));
        po.setQuantity(body.get("quantity") != null ? Integer.valueOf(body.get("quantity").toString()) : null);
        po.setRate(body.get("rate") != null ? new BigDecimal(body.get("rate").toString()) : null);
        po.setTaxPercent(body.get("taxPercent") != null ? new BigDecimal(body.get("taxPercent").toString()) : BigDecimal.ZERO);
        po.setDiscountPercent(body.get("discountPercent") != null ? new BigDecimal(body.get("discountPercent").toString()) : BigDecimal.ZERO);
        // totalAmount = qty * rate * (1 + tax/100) * (1 - discount/100)
        if (po.getQuantity() != null && po.getRate() != null) {
            BigDecimal base = po.getRate().multiply(BigDecimal.valueOf(po.getQuantity()));
            BigDecimal withTax = base.multiply(BigDecimal.ONE.add(po.getTaxPercent().divide(BigDecimal.valueOf(100))));
            BigDecimal total = withTax.multiply(BigDecimal.ONE.subtract(po.getDiscountPercent().divide(BigDecimal.valueOf(100))));
            po.setTotalAmount(total.setScale(2, java.math.RoundingMode.HALF_UP));
        }
        po.setStatus("PENDING");
        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.PURCHASE_ORDER, po, PurchaseOrder::setPoNumber, repo));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> updateStatus(@PathVariable Long id, @RequestParam String status) {
        return repo.findById(id).map(po -> {
            po.setStatus(status);
            return ResponseEntity.ok(repo.save(po));
        }).orElse(ResponseEntity.notFound().build());
    }
}
