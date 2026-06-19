package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.StockTransfer;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.StockTransferRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/inventory/transfers")
@RequiredArgsConstructor
public class StockTransferController {

    private final StockTransferRepository repo;
    private final InventoryItemRepository itemRepo;

    @GetMapping
    public List<StockTransfer> getAll() { return repo.findAllByOrderByTransferDateDesc(); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        StockTransfer transfer = new StockTransfer();
        transfer.setTransferNumber("TRF" + LocalDate.now().toString().replace("-", "") +
                String.format("%04d", repo.count() + 1));
        transfer.setTransferDate(LocalDate.now());
        transfer.setSourceLocation((String) body.get("sourceLocation"));
        transfer.setDestinationLocation((String) body.get("destinationLocation"));
        transfer.setBatchNumber((String) body.get("batchNumber"));
        transfer.setTransferredBy((String) body.get("transferredBy"));
        transfer.setRemarks((String) body.get("remarks"));
        transfer.setQuantity(body.get("quantity") != null ? Integer.valueOf(body.get("quantity").toString()) : 0);
        if (body.get("itemId") != null)
            itemRepo.findById(Long.valueOf(body.get("itemId").toString())).ifPresent(transfer::setItem);
        transfer.setStatus("COMPLETED");
        return ResponseEntity.ok(repo.save(transfer));
    }
}
