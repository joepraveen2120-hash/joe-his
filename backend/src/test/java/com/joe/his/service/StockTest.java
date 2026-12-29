package com.joe.his.service;

import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** The Pharmacy and the Inventory page must show the same stock. */
class StockTest {

    private final InventoryItemRepository items = mock(InventoryItemRepository.class);
    private final MedicineRepository medicines = mock(MedicineRepository.class);
    private final Locks locks = mock(Locks.class);
    private final EntityManager em = mock(EntityManager.class);
    private final Stock stock = new Stock(items, medicines, locks, em);
    private final InventoryItem item = new InventoryItem();
    private final Medicine medicine = new Medicine();

    @BeforeEach
    void sameCode() {
        item.setItemCode("PCM500");
        item.setCategory("Medicine");
        item.setCurrentStock(40);
        medicine.setMedicineCode("PCM500");
        medicine.setStock(100);
        when(items.findByItemCode("PCM500")).thenReturn(Optional.of(item));
        when(medicines.findByMedicineCode("PCM500")).thenReturn(Optional.of(medicine));
    }

    @Test
    void settingTheItemSetsBothEvenIfTheyDiffered() {
        assertSame(medicine, stock.set(item, 70).orElseThrow());
        both(70);
    }

    @Test
    void settingTheMedicineSetsBothEvenIfTheyDiffered() {
        stock.set(medicine, 70);
        both(70);
    }

    @Test
    void neverBelowZero() {
        stock.set(medicine, -5);
        both(0);
        stock.change(item, -5);
        both(0);
    }

    @Test
    void locksBeforeReading() {
        stock.set(item, 70);
        InOrder order = inOrder(locks, em);
        order.verify(locks).stock(List.of("PCM500"));
        order.verify(em).refresh(item);
        order.verify(em).refresh(medicine);
    }

    @Test
    void anotherCategoryDoesNotSeparateThem() {
        item.setCategory("Consumables");
        assertSame(medicine, stock.set(item, 70).orElseThrow());
        both(70);
    }

    @Test
    void anItemThatIsNoMedicineChangesAlone() {
        item.setItemCode("GLOVES");
        assertTrue(stock.set(item, 70).isEmpty());
        assertEquals(70, item.getCurrentStock());
        assertEquals(100, medicine.getStock());
    }

    private void both(int expected) {
        assertEquals(expected, item.getCurrentStock());
        assertEquals(expected, medicine.getStock());
    }
}
