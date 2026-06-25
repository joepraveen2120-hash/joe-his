package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.StockReturn;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockReturnRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/returns")
@RequiredArgsConstructor
public class StockReturnController {

    private final StockReturnRepository repo;
    private final InventoryItemRepository itemRepo;
    private final MedicineRepository medicineRepo;

    @GetMapping
    public List<StockReturn> getAll() { return repo.findAllByOrderByReturnDateDesc(); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        StockReturn ret = new StockReturn();
        ret.setReturnNumber("RET" + LocalDate.now().toString().replace("-", "") +
                String.format("%04d", repo.count() + 1));
        ret.setReturnDate(LocalDate.now());
        ret.setBatchNumber((String) body.get("batchNumber"));
        ret.setReason((String) body.get("reason"));
        ret.setReturnedBy((String) body.get("returnedBy"));
        ret.setQuantity(body.get("quantity") != null ? Integer.valueOf(body.get("quantity").toString()) : 0);
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(item -> {
                ret.setItem(item);
                // Add back to stock
                int qty = ret.getQuantity() == null ? 0 : ret.getQuantity();
                item.setCurrentStock((item.getCurrentStock() == null ? 0 : item.getCurrentStock()) + qty);
                itemRepo.save(item);
                // Mirror to Medicine master
                if ("Medicine".equalsIgnoreCase(item.getCategory())) {
                    medicineRepo.findByMedicineCode(item.getItemCode()).ifPresent(med -> {
                        med.setStock((med.getStock() == null ? 0 : med.getStock()) + qty);
                        medicineRepo.save(med);
                    });
                }
            });
        ret.setStatus("RETURNED");
        return ResponseEntity.ok(repo.save(ret));
    }
}
