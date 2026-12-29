package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.GoodsReceiptNote;
import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.entity.inventory.StockBatch;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.inventory.GoodsReceiptNoteRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.PurchaseOrderRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import com.joe.his.repository.inventory.VendorRepository;
import com.joe.his.service.Locks;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.Stock;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** The same goods count once, whether their batch or their goods receipt is entered first. */
class BatchAndReceiptTest {

    private static final Boolean NOT_ASKED = null, SAME_GOODS = true, ANOTHER_DELIVERY = false;
    private static final int SAVED = 200, ASKS = 409;

    private final List<StockBatch> batches = new ArrayList<>();
    private final List<GoodsReceiptNote> receipts = new ArrayList<>();
    private final InventoryItem item = new InventoryItem();

    private final InventoryItemRepository itemRepo = mock(InventoryItemRepository.class);
    private final StockBatchRepository batchRepo = mock(StockBatchRepository.class);
    private final GoodsReceiptNoteRepository receiptRepo = mock(GoodsReceiptNoteRepository.class);
    private final RecordNumbers numbers = mock(RecordNumbers.class);
    private final Stock stock = new Stock(itemRepo, mock(MedicineRepository.class), mock(Locks.class), mock(EntityManager.class));
    private final StockBatchController batchList = new StockBatchController(batchRepo, itemRepo, receiptRepo, stock);
    private final GoodsReceiptNoteController receiptList = new GoodsReceiptNoteController(receiptRepo, numbers, mock(VendorRepository.class),
            mock(PurchaseOrderRepository.class), itemRepo, batchRepo, stock);

    @BeforeEach
    void aStockOf100() {
        item.setId(1L);
        item.setItemCode("GLOVES");
        item.setCategory("Consumables");
        item.setCurrentStock(100);
        when(itemRepo.findById(1L)).thenReturn(Optional.of(item));
        when(batchRepo.save(any())).thenAnswer(call -> { batches.add(call.getArgument(0)); return call.getArgument(0); });
        when(numbers.save(any(), any(), any(), any())).thenAnswer(call -> { receipts.add(call.getArgument(1)); return call.getArgument(1); });
        when(receiptRepo.received(1L, "B1")).thenAnswer(call -> receipts.stream().anyMatch(r -> r.getAcceptedQuantity() > 0));
        when(batchRepo.findWithoutReceipt(1L, "B1")).thenAnswer(call -> batches.stream().filter(b -> b.getWithoutReceipt() > 0).toList());
    }

    @Test
    void theReceiptFirst() {
        assertEquals(SAVED, receipt(10, 10, NOT_ASKED));
        batch(10);
        stockIs(110);
    }

    @Test
    void theBatchFirst() {
        batch(10);
        stockIs(110);
        assertEquals(ASKS, receipt(10, 10, NOT_ASKED));
        assertTrue(receipts.isEmpty(), "nothing is saved before the answer");
        stockIs(110);
        assertEquals(SAVED, receipt(10, 10, SAME_GOODS));
        stockIs(110);
    }

    @Test
    void anotherDeliveryOfTheSameBatchIsAdded() {
        batch(10);
        assertEquals(SAVED, receipt(20, 20, ANOTHER_DELIVERY));
        stockIs(130);
        // The first goods still wait for their own receipt
        assertEquals(ASKS, receipt(10, 10, NOT_ASKED));
        assertEquals(SAVED, receipt(10, 10, SAME_GOODS));
        stockIs(130);
        assertEquals(SAVED, receipt(5, 5, NOT_ASKED));
        stockIs(135);
    }

    @Test
    void onlyAcceptedGoodsStayInTheStock() {
        batch(10);
        receipt(10, 8, SAME_GOODS);
        stockIs(108);
        batch(10);   // a receipt exists now: only a record of the batch
        stockIs(108);
    }

    @Test
    void rejectedGoodsLeaveTheStock() {
        batch(10);
        assertEquals(ASKS, receipt(10, 0, NOT_ASKED));
        receipt(10, 0, SAME_GOODS);
        stockIs(100);
    }

    @Test
    void deliveredInParts() {
        batch(10);
        receipt(4, 4, SAME_GOODS);
        stockIs(110);
        receipt(8, 8, SAME_GOODS);   // 6 of them are in the stock already
        stockIs(112);
    }

    @Test
    void theSameGoodsCannotBeReceivedTwice() {
        batch(10);
        assertEquals(SAVED, receipt(10, 10, SAME_GOODS));
        assertEquals(409, receipt(10, 10, SAME_GOODS), "somebody else has saved this receipt in the meantime");
        stockIs(110);
    }

    private void batch(int quantity) {
        assertEquals(SAVED, batchList.create(Map.of("itemId", 1, "batchNumber", "B1", "quantityAvailable", quantity)).getStatusCode().value());
    }

    private int receipt(int received, int accepted, Boolean sameGoods) {
        Map<String, Object> body = new HashMap<>(Map.of("itemId", 1, "batchNumber", "B1", "receivedQuantity", received, "acceptedQuantity", accepted));
        if (sameGoods != null) body.put("sameGoods", sameGoods);
        return receiptList.create(body).getStatusCode().value();
    }

    private void stockIs(int expected) { assertEquals(expected, item.getCurrentStock()); }
}
