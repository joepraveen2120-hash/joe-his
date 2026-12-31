package com.joe.his.controller.inventory;

import com.joe.his.entity.inventory.GoodsReceiptNote;
import com.joe.his.entity.inventory.PurchaseOrder;
import com.joe.his.entity.inventory.PurchaseRequisition;
import com.joe.his.repository.inventory.GoodsReceiptNoteRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.repository.inventory.PurchaseOrderRepository;
import com.joe.his.repository.inventory.PurchaseRequisitionRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import com.joe.his.repository.inventory.VendorRepository;
import com.joe.his.service.Batches;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.Stock;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Request, order and delivery belong together: each step finishes the one before it. */
class BuyingTest {

    private final RecordNumbers numbers = mock(RecordNumbers.class);
    private final PurchaseRequisitionRepository requests = mock(PurchaseRequisitionRepository.class);
    private final PurchaseOrderRepository orders = mock(PurchaseOrderRepository.class);
    private final GoodsReceiptNoteRepository deliveries = mock(GoodsReceiptNoteRepository.class);
    private final PurchaseOrderController orderList = new PurchaseOrderController(orders, numbers, mock(VendorRepository.class), mock(InventoryItemRepository.class), requests);
    private final GoodsReceiptNoteController deliveryList = new GoodsReceiptNoteController(deliveries, numbers, mock(VendorRepository.class), orders,
            mock(InventoryItemRepository.class), mock(StockBatchRepository.class), mock(Stock.class), mock(Batches.class));

    @Test
    void anOrderFinishesItsRequest() {
        PurchaseRequisition request = new PurchaseRequisition();
        request.setStatus("APPROVED");
        when(requests.findById(3L)).thenReturn(Optional.of(request));
        orderList.create(Map.of("prId", 3, "quantity", 20));
        assertEquals("ORDERED", request.getStatus());
    }

    @Test
    void theOrderIsReceivedWhenEverythingHasCome() {
        PurchaseOrder order = orderOf(20);
        deliver(12);
        assertEquals("SENT", order.getStatus(), "8 are still to come");
        when(deliveries.acceptedFor(5L)).thenReturn(12L);
        deliver(8);
        assertEquals("RECEIVED", order.getStatus());
    }

    @Test
    void rejectedGoodsAreStillToCome() {
        PurchaseOrder order = orderOf(20);
        deliveryList.create(Map.of("poId", 5, "receivedQuantity", 20, "acceptedQuantity", 15, "rejectedQuantity", 5));
        assertEquals("SENT", order.getStatus());
    }

    private PurchaseOrder orderOf(int quantity) {
        PurchaseOrder order = new PurchaseOrder();
        order.setId(5L);
        order.setQuantity(quantity);
        order.setStatus("SENT");
        when(orders.findById(5L)).thenReturn(Optional.of(order));
        when(numbers.save(any(), any(GoodsReceiptNote.class), any(), any())).thenAnswer(call -> call.getArgument(1));
        return order;
    }

    private void deliver(int quantity) { deliveryList.create(Map.of("poId", 5, "receivedQuantity", quantity, "acceptedQuantity", quantity)); }
}
