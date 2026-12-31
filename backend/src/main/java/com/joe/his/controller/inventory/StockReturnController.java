package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.StockReturn;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockReturnRepository;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.Stock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/returns")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MASTERS_VIEW')")
public class StockReturnController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE', 'PHARMACY_CREATE')";

    private final StockReturnRepository repo;
    private final RecordNumbers numbers;
    private final InventoryItemRepository itemRepo;
    private final Stock stock;

    @GetMapping
    public List<StockReturn> getAll() { return repo.findAllByOrderByReturnDateDescIdDesc(); }

    @PostMapping
    @PreAuthorize(CREATE)
    @Transactional
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        StockReturn ret = new StockReturn();
        ret.setReturnDate(LocalDate.now());
        ret.setBatchNumber((String) body.get("batchNumber"));
        ret.setReason((String) body.get("reason"));
        ret.setReturnedBy((String) body.get("returnedBy"));
        ret.setQuantity(body.get("quantity") != null ? Integer.valueOf(body.get("quantity").toString()) : 0);
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(item -> {
                ret.setItem(item);
                stock.change(item, ret.getQuantity());
            });
        ret.setStatus("RETURNED");
        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.STOCK_RETURN, ret, StockReturn::setReturnNumber, repo));
    }
}
