package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.GoodsReceiptNote;
import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.entity.inventory.PurchaseOrder;
import com.joe.his.entity.inventory.StockBatch;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.inventory.ConsumptionRecordRepository;
import com.joe.his.repository.inventory.GoodsReceiptNoteRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.PurchaseOrderRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import com.joe.his.repository.inventory.VendorRepository;
import com.joe.his.service.Batches;
import com.joe.his.service.Locks;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.Stock;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

/** The same goods count once, whether their batch or their goods receipt is entered first, and a delivery stands on the list of batches. */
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
    private final ConsumptionRecordRepository used = mock(ConsumptionRecordRepository.class);
    private final Batches list = new Batches(batchRepo, receiptRepo, stock);
    private final PurchaseOrderRepository orderRepo = mock(PurchaseOrderRepository.class);
    private final StockBatchController batchList = new StockBatchController(batchRepo, itemRepo, receiptRepo, stock, used, list);
    private final GoodsReceiptNoteController receiptList = new GoodsReceiptNoteController(receiptRepo, numbers, mock(VendorRepository.class),
            orderRepo, itemRepo, batchRepo, stock, list);

    @BeforeEach
    void aStockOf100() {
        item.setId(1L);
        item.setItemCode("GLOVES");
        item.setCategory("Consumables");
        item.setCurrentStock(100);
        when(itemRepo.findById(1L)).thenReturn(Optional.of(item));
        when(batchRepo.save(any())).thenAnswer(call -> { if (!batches.contains(call.getArgument(0))) batches.add(call.getArgument(0)); return call.getArgument(0); });
        when(numbers.save(any(), any(), any(), any())).thenAnswer(call -> { GoodsReceiptNote r = call.getArgument(1); receipts.add(r); r.setGrnNumber("GRN" + receipts.size()); return r; });
        when(receiptRepo.received(1L, "B1")).thenAnswer(call -> receipts.stream().anyMatch(r -> r.getAcceptedQuantity() > 0));
        when(batchRepo.findWithoutReceipt(1L, "B1")).thenAnswer(call -> batches.stream().filter(b -> b.getWithoutReceipt() > 0).toList());
        when(batchRepo.findOpen(eq(1L), any())).thenAnswer(call -> batches.stream().filter(b -> b.getBatchNumber().equals(call.getArgument(1)) && "ACTIVE".equals(b.getStatus())).toList());
    }

    @Test
    void theReceiptFirst() {
        assertEquals(SAVED, receipt(10, 10, NOT_ASKED));
        listed(10);
        assertEquals(ASKS, enter(10), "it is on the list already");
        stockIs(110);
        listed(10);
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
        listed(10);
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
        listed(35);
    }

    @Test
    void onlyAcceptedGoodsStayInTheStock() {
        batch(10);
        receipt(10, 8, SAME_GOODS);
        stockIs(108);
        listed(8);
    }

    @Test
    void rejectedGoodsLeaveTheStock() {
        batch(10);
        assertEquals(ASKS, receipt(10, 0, NOT_ASKED));
        receipt(10, 0, SAME_GOODS);
        stockIs(100);
        assertEquals("EXHAUSTED", batches.get(0).getStatus());
        assertEquals(SAVED, receipt(10, 0, NOT_ASKED));
        assertEquals(1, batches.size(), "nothing came into the stock");
    }

    @Test
    void deliveredInParts() {
        batch(10);
        receipt(4, 4, SAME_GOODS);
        stockIs(110);
        receipt(8, 8, SAME_GOODS);   // 6 of them are in the stock already
        stockIs(112);
        listed(12);
    }

    @Test
    void theSameGoodsCannotBeReceivedTwice() {
        batch(10);
        assertEquals(SAVED, receipt(10, 10, SAME_GOODS));
        assertEquals(409, receipt(10, 10, SAME_GOODS), "somebody else has saved this receipt in the meantime");
        stockIs(110);
    }

    @Test
    void whatIsLeftOfAnExpiredBatchLeavesTheStock() {
        batch(10);
        when(batchRepo.findById(7L)).thenReturn(Optional.of(batches.get(0)));
        // 6 of the 10 were dispensed meanwhile, which does not show in the batch
        assertEquals(SAVED, batchList.takeOut(7L, Map.of("quantity", 4)).getStatusCode().value());
        stockIs(106);
        assertEquals(0, batches.get(0).getQuantityAvailable());
        assertEquals("EXPIRED", batches.get(0).getStatus());
        verify(used).save(any());
        assertEquals(400, batchList.takeOut(7L, Map.of("quantity", 4)).getStatusCode().value(), "only once");
        stockIs(106);
    }

    @Test
    void theReceiptOfABatchThatWasTakenOutAddsNothing() {
        batch(10);
        when(batchRepo.findById(7L)).thenReturn(Optional.of(batches.get(0)));
        batchList.takeOut(7L, Map.of("quantity", 10));
        stockIs(100);
        receipt(10, 10, SAME_GOODS);
        stockIs(100);
        assertEquals("EXPIRED", batches.get(0).getStatus());
        assertEquals(SAVED, receipt(4, 4, NOT_ASKED));
        assertEquals(2, batches.size(), "what comes after that is a new entry");
        stockIs(104);
    }

    // ── What a delivery writes on the list of batches ──

    private static final LocalDate MARCH = LocalDate.of(2028, 3, 31), APRIL = LocalDate.of(2028, 4, 30);

    @Test
    void aDeliveryBringsItsDatesAndItsPrice() {
        PurchaseOrder order = PurchaseOrder.builder().id(5L).rate(new BigDecimal("12.50")).quantity(10).build();
        when(orderRepo.findById(5L)).thenReturn(Optional.of(order));
        assertEquals(SAVED, deliver(Map.of("batchNumber", " B1 ", "expiryDate", "2028-03-31", "manufacturingDate", "2026-03-31", "poId", 5)));
        listed(10);
        StockBatch batch = batches.get(0);
        assertEquals(List.of("B1", MARCH, LocalDate.of(2026, 3, 31), new BigDecimal("12.50"), 0), List.of(batch.getBatchNumber(), batch.getExpiryDate(), batch.getManufacturingDate(), batch.getPurchaseCost(), batch.getWithoutReceipt()));
    }

    @Test
    void anotherExpiryDateOfTheSameBatchIsAskedFor() {
        deliver(Map.of("batchNumber", "B1", "expiryDate", "2028-03-31"));
        assertEquals(ASKS, deliver(Map.of("batchNumber", "B1", "expiryDate", "2028-04-30")));
        stockIs(110);
        assertEquals(SAVED, deliver(Map.of("batchNumber", "B1", "expiryDate", "2028-04-30", "expiryChecked", true)));
        assertEquals(List.of(MARCH, APRIL), batches.stream().map(StockBatch::getExpiryDate).toList(), "both dates warn");
        assertEquals(SAVED, deliver(Map.of("batchNumber", "B1", "expiryDate", "2028-04-30")), "both are known now");
        assertEquals(List.of(10, 20), batches.stream().map(StockBatch::getQuantityAvailable).toList());
        assertEquals(SAVED, deliver(Map.of("batchNumber", "B1", "expiryDate", "2030-01-01", "acceptedQuantity", 0)), "rejected goods need no question");
        stockIs(130);
    }

    @Test
    void theReceiptCorrectsTheDateOfTheSameGoods() {
        batch(10);
        batches.get(0).setExpiryDate(MARCH);
        assertEquals(ASKS, deliver(Map.of("batchNumber", "B1", "expiryDate", "2028-04-30", "sameGoods", true)));
        assertEquals(10, batches.get(0).getWithoutReceipt(), "nothing is changed before the answer");
        assertEquals(SAVED, deliver(Map.of("batchNumber", "B1", "expiryDate", "2028-04-30", "sameGoods", true, "expiryChecked", true)));
        assertEquals(APRIL, batches.get(0).getExpiryDate());
        listed(10);
        stockIs(110);
    }

    @Test
    void goodsWithoutABatchNumberStandUnderTheirDelivery() {
        deliver(Map.of("expiryDate", "2028-03-31"));
        assertEquals("GRN1", batches.get(0).getBatchNumber());
        deliver(Map.of("batchNumber", "  "));
        assertEquals(1, batches.size(), "without a number and a date there is nothing to warn of");
        stockIs(120);
    }

    @Test
    void oldDeliveriesComeOnTheListWithoutChangingTheStock() {
        for (int accepted : new int[]{10, 5}) receipts.add(GoodsReceiptNote.builder().grnNumber("OLD" + accepted).item(item).batchNumber("B1").expiryDate(MARCH).acceptedQuantity(accepted).build());
        when(receiptRepo.findNotOnTheList()).thenReturn(receipts);
        assertEquals(Map.of("added", 2), batchList.addMissing());
        listed(15);
        stockIs(100);
    }

    /** The one entry of B1 that is in the stock */
    private void listed(int quantity) {
        assertEquals(List.of(quantity), batches.stream().filter(b -> "ACTIVE".equals(b.getStatus())).map(StockBatch::getQuantityAvailable).toList());
    }

    /** Ten pieces, unless said otherwise */
    private int deliver(Map<String, Object> more) {
        Map<String, Object> body = new HashMap<>(Map.of("itemId", 1, "receivedQuantity", 10, "acceptedQuantity", 10));
        body.putAll(more);
        return receiptList.create(body).getStatusCode().value();
    }

    private int enter(int quantity) { return batchList.create(Map.of("itemId", 1, "batchNumber", "B1", "quantityAvailable", quantity)).getStatusCode().value(); }

    private void batch(int quantity) { assertEquals(SAVED, enter(quantity)); }

    private int receipt(int received, int accepted, Boolean sameGoods) {
        Map<String, Object> body = new HashMap<>(Map.of("itemId", 1, "batchNumber", "B1", "receivedQuantity", received, "acceptedQuantity", accepted));
        if (sameGoods != null) body.put("sameGoods", sameGoods);
        return receiptList.create(body).getStatusCode().value();
    }

    private void stockIs(int expected) { assertEquals(expected, item.getCurrentStock()); }
}
