package com.joe.his.controller;

import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.entity.pharmacy.PharmacyOrder;
import com.joe.his.entity.pharmacy.PharmacyOrderItem;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.PharmacyOrderRepository;
import com.joe.his.service.Locks;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.Stock;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

@RestController
@RequestMapping("/api/pharmacy")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('PHARMACY_VIEW')")
public class PharmacyController {

    private static final String EDIT = "@perm.has('PHARMACY_EDIT')";
    private static final String CANCELLED = "This order has been cancelled. It can no longer be verified or dispensed.";

    private final PharmacyOrderRepository orderRepo;
    private final MedicineRepository      medicineRepo;
    private final PatientRepository       patientRepo;
    private final DoctorRepository        doctorRepo;
    private final Stock stock;
    private final Locks locks;
    private final RecordNumbers numbers;

    // ── Orders ────────────────────────────────────────────────────────────────

    /** @param open only the orders that still have to be verified or dispensed */
    @GetMapping("/orders")
    public List<PharmacyOrder> getOrders(
            @RequestParam(defaultValue = "false") boolean open,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {

        if (open) return orderRepo.findByStatusInOrderById(PharmacyOrder.Status.OPEN);

        List<PharmacyOrder> list;
        if (from != null || to != null) {
            LocalDateTime f = from != null ? from.atStartOfDay() : LocalDate.of(2000,1,1).atStartOfDay();
            LocalDateTime t = to   != null ? to.atTime(23,59,59) : LocalDate.now().atTime(23,59,59);
            list = orderRepo.findByCreatedDateBetweenOrderById(f, t);
        } else {
            list = orderRepo.findAllByOrderByIdDesc();
        }
        if (status != null && !status.isBlank() && !status.equals("ALL")) {
            try {
                PharmacyOrder.Status s = PharmacyOrder.Status.valueOf(status);
                list = list.stream().filter(o -> o.getStatus() == s).toList();
            } catch (IllegalArgumentException ignored) {}
        }
        return list;
    }

    @GetMapping("/orders/{id}")
    public ResponseEntity<?> getOrder(@PathVariable Long id) {
        return orderRepo.findById(id).map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /** The order with the number that stands on the printed prescription. */
    @GetMapping("/orders/number/{number}")
    public ResponseEntity<PharmacyOrder> getOrderByNumber(@PathVariable String number) {
        return ResponseEntity.of(orderRepo.findByOrderNumber(number.strip().toUpperCase(Locale.ROOT)));
    }

    @PostMapping("/orders")
    @PreAuthorize("@perm.has('PHARMACY_CREATE')")
    public ResponseEntity<?> createOrder(@RequestBody Map<String, Object> body) {
        PharmacyOrder o = new PharmacyOrder();

        Long patientId = body.get("patientId") != null ? Long.valueOf(body.get("patientId").toString()) : null;
        if (patientId == null) return ResponseEntity.badRequest().body("patientId required");
        patientRepo.findById(patientId).ifPresent(o::setPatient);

        if (body.get("doctorId") != null)
            doctorRepo.findById(Long.valueOf(body.get("doctorId").toString())).ifPresent(o::setDoctor);

        if (body.get("consultationId") != null)
            o.setConsultationId(body.get("consultationId").toString());

        o.setNotes(str(body, "notes"));
        o.setStatus(PharmacyOrder.Status.PENDING);

        // Items
        if (body.get("items") instanceof List<?> rawItems) {
            for (Object raw : rawItems) {
                if (!(raw instanceof Map<?, ?> itemMap)) continue;
                @SuppressWarnings("unchecked")
                Map<String, Object> im = (Map<String, Object>) itemMap;

                PharmacyOrderItem item = new PharmacyOrderItem();
                item.setOrder(o);
                item.setMedicineName(str(im, "medicineName"));
                item.setDose(str(im, "dose"));
                item.setFrequency(str(im, "frequency"));
                item.setRoute(str(im, "route"));
                item.setDuration(str(im, "duration"));
                item.setInstructions(str(im, "instructions"));
                item.setQuantityPrescribed(im.get("quantityPrescribed") != null ? Integer.valueOf(im.get("quantityPrescribed").toString()) : null);

                if (im.get("medicineId") != null) {
                    Long medId = Long.valueOf(im.get("medicineId").toString());
                    medicineRepo.findById(medId).ifPresent(med -> {
                        item.setMedicine(med);
                        if (item.getMedicineName() == null) item.setMedicineName(med.getMedicineName());
                        item.setUnitPrice(med.getSellingPrice() != null ? med.getSellingPrice() : med.getUnitPrice());
                    });
                }
                o.getItems().add(item);
            }
        }
        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.PHARMACY_ORDER, o, PharmacyOrder::setOrderNumber, orderRepo));
    }

    @PutMapping("/orders/{id}")
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> updateOrder(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        locks.pharmacyOrder(id);
        return orderRepo.findById(id).map(o -> {
            if (o.getStatus() == PharmacyOrder.Status.DISPENSED)
                return ResponseEntity.badRequest().body("Already dispensed");
            if (o.getStatus() == PharmacyOrder.Status.CANCELLED)
                return ResponseEntity.badRequest().body(CANCELLED);
            if (body.get("notes") != null) o.setNotes(str(body, "notes"));
            // What was changed has to be verified again
            o.setStatus(PharmacyOrder.Status.PENDING);
            o.setVerifiedBy(null);
            o.setVerifiedAt(null);

            // Replace items if provided
            if (body.get("items") instanceof List<?> rawItems) {
                o.getItems().clear();
                for (Object raw : rawItems) {
                    if (!(raw instanceof Map<?, ?> itemMap)) continue;
                    @SuppressWarnings("unchecked")
                    Map<String, Object> im = (Map<String, Object>) itemMap;

                    PharmacyOrderItem item = new PharmacyOrderItem();
                    item.setOrder(o);
                    item.setMedicineName(str(im, "medicineName"));
                    item.setDose(str(im, "dose"));
                    item.setFrequency(str(im, "frequency"));
                    item.setRoute(str(im, "route"));
                    item.setDuration(str(im, "duration"));
                    item.setInstructions(str(im, "instructions"));
                    item.setQuantityPrescribed(im.get("quantityPrescribed") != null ? Integer.valueOf(im.get("quantityPrescribed").toString()) : null);

                    if (im.get("medicineId") != null) {
                        Long medId = Long.valueOf(im.get("medicineId").toString());
                        medicineRepo.findById(medId).ifPresent(med -> {
                            item.setMedicine(med);
                            item.setUnitPrice(med.getSellingPrice() != null ? med.getSellingPrice() : med.getUnitPrice());
                        });
                    }
                    o.getItems().add(item);
                }
            }
            return ResponseEntity.ok(orderRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Verify ────────────────────────────────────────────────────────────────

    @PostMapping("/orders/{id}/verify")
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> verify(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        locks.pharmacyOrder(id);
        return orderRepo.findById(id).map(o -> {
            if (o.getStatus() == PharmacyOrder.Status.DISPENSED)
                return ResponseEntity.badRequest().body("Already dispensed");
            if (o.getStatus() == PharmacyOrder.Status.CANCELLED)
                return ResponseEntity.badRequest().body(CANCELLED);
            // Link medicines to items if medicineId provided
            for (PharmacyOrderItem item : o.getItems()) {
                if (item.getMedicine() == null && item.getMedicineName() != null) {
                    // Try match by name
                    medicineRepo.findAll().stream()
                        .filter(m -> m.getMedicineName().equalsIgnoreCase(item.getMedicineName()))
                        .findFirst()
                        .ifPresent(item::setMedicine);
                }
            }
            o.setStatus(PharmacyOrder.Status.VERIFIED);
            o.setVerifiedBy(str(body, "verifiedBy"));
            o.setVerifiedAt(LocalDateTime.now());
            return ResponseEntity.ok(orderRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Dispense ──────────────────────────────────────────────────────────────

    @PostMapping("/orders/{id}/dispense")
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> dispense(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        locks.pharmacyOrder(id);
        return orderRepo.findById(id).map(o -> {
            if (o.getStatus() == PharmacyOrder.Status.DISPENSED)
                return ResponseEntity.badRequest().body("Already dispensed");
            if (o.getStatus() == PharmacyOrder.Status.CANCELLED)
                return ResponseEntity.badRequest().body(CANCELLED);

            @SuppressWarnings("unchecked")
            List<Map<String, Object>> dispenseItems = body.get("items") instanceof List
                    ? (List<Map<String, Object>>) body.get("items") : List.of();
            if (dispenseItems.stream().anyMatch(di -> di.get("quantityDispensed") != null && Integer.parseInt(di.get("quantityDispensed").toString()) < 0))
                return ResponseEntity.badRequest().body("A quantity cannot be below 0.");

            stock.lock(o.getItems().stream().map(PharmacyOrderItem::getMedicine).filter(Objects::nonNull).map(Medicine::getMedicineCode).toList());

            BigDecimal total = BigDecimal.ZERO;

            // Process each item — deduct stock
            for (PharmacyOrderItem item : o.getItems()) {
                // Find matching dispense qty from body
                int qtyToDispense = item.getQuantityPrescribed() != null ? item.getQuantityPrescribed() : 1;
                String batch = item.getBatchNumber();

                for (Map<String, Object> di : dispenseItems) {
                    if (di.get("itemId") != null && Long.valueOf(di.get("itemId").toString()).equals(item.getId())) {
                        if (di.get("quantityDispensed") != null)
                            qtyToDispense = Integer.parseInt(di.get("quantityDispensed").toString());
                        if (di.get("batchNumber") != null)
                            batch = di.get("batchNumber").toString();
                        break;
                    }
                }

                item.setQuantityDispensed(qtyToDispense);
                item.setBatchNumber(batch);

                // Deduct stock from medicine and mirror to Inventory
                if (item.getMedicine() != null) {
                    Medicine med = item.getMedicine();
                    stock.change(med, -qtyToDispense);

                    // Calculate line total
                    BigDecimal price = med.getSellingPrice() != null ? med.getSellingPrice()
                                     : med.getUnitPrice() != null ? med.getUnitPrice() : BigDecimal.ZERO;
                    item.setUnitPrice(price);
                    item.setLineTotal(price.multiply(BigDecimal.valueOf(qtyToDispense)));
                    total = total.add(item.getLineTotal());
                }
            }

            o.setStatus(PharmacyOrder.Status.DISPENSED);
            o.setDispensedBy(str(body, "dispensedBy"));
            o.setDispensedAt(LocalDateTime.now());
            o.setTotalAmount(total);
            return ResponseEntity.ok(orderRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Cancel ────────────────────────────────────────────────────────────────

    @PostMapping("/orders/{id}/cancel")
    @PreAuthorize(EDIT)
    @Transactional
    public ResponseEntity<?> cancel(@PathVariable Long id) {
        locks.pharmacyOrder(id);
        return orderRepo.findById(id).map(o -> {
            if (o.getStatus() == PharmacyOrder.Status.DISPENSED)
                return ResponseEntity.badRequest().body("Already dispensed");
            o.setStatus(PharmacyOrder.Status.CANCELLED);
            return ResponseEntity.ok(orderRepo.save(o));
        }).orElse(ResponseEntity.notFound().build());
    }

    // ── Stock adjust ──────────────────────────────────────────────────────────

    @PostMapping("/medicines/{id}/adjust-stock")
    @PreAuthorize("@perm.has('PHARMACY_EDIT', 'MASTERS_EDIT')")
    @Transactional
    public ResponseEntity<?> adjustStock(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return medicineRepo.findById(id).map(m -> {
            int adjustment = Integer.parseInt(body.get("adjustment").toString());
            stock.change(m, adjustment);
            if (body.get("batchNumber") != null) m.setBatchNumber(body.get("batchNumber").toString());
            if (body.get("expiryDate") != null && !body.get("expiryDate").toString().isBlank()) {
                try { m.setExpiryDate(LocalDate.parse(body.get("expiryDate").toString())); } catch (Exception ignored) {}
            }
            return ResponseEntity.ok(m);
        }).orElse(ResponseEntity.notFound().build());
    }

    private String str(Map<String, Object> m, String k) {
        return m.get(k) != null ? m.get(k).toString() : null;
    }
}
