package com.joe.his.controller;

import com.joe.his.controller.inventory.InventoryItemController;
import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.service.Locks;
import com.joe.his.service.Stock;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.http.ResponseEntity;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** One code has one stock, whether the pharmacy or the inventory gets it first. */
class SameCodeTest {

    private final Map<String, Medicine> medicines = new HashMap<>();
    private final Map<String, InventoryItem> items = new HashMap<>();
    private final MedicineRepository medicineRepo = mock(MedicineRepository.class);
    private final InventoryItemRepository itemRepo = mock(InventoryItemRepository.class);
    private final Locks locks = mock(Locks.class);
    private final Stock stock = new Stock(itemRepo, medicineRepo, locks, mock(EntityManager.class));
    private final MedicineController pharmacy = new MedicineController(medicineRepo, itemRepo, stock);
    private final InventoryItemController inventory = new InventoryItemController(itemRepo, stock);

    @BeforeEach
    void bothLists() {
        when(medicineRepo.findByMedicineCode(any())).thenAnswer(call -> Optional.ofNullable(medicines.get(call.<String>getArgument(0))));
        when(medicineRepo.existsByMedicineCode(any())).thenAnswer(call -> medicines.containsKey(call.<String>getArgument(0)));
        when(medicineRepo.save(any())).thenAnswer(call -> { Medicine m = call.getArgument(0); medicines.put(m.getMedicineCode(), m); return m; });
        when(itemRepo.findByItemCode(any())).thenAnswer(call -> Optional.ofNullable(items.get(call.<String>getArgument(0))));
        when(itemRepo.existsByItemCode(any())).thenAnswer(call -> items.containsKey(call.<String>getArgument(0)));
        when(itemRepo.save(any())).thenAnswer(call -> { InventoryItem i = call.getArgument(0); items.put(i.getItemCode(), i); return i; });
    }

    @Test
    void aMedicineStartsWithTheStockOfTheInventory() {
        inInventory("PCM500", "Medicine", 50);
        saved(addMedicine("PCM500", null));
        bothHave("PCM500", 50);
        inInventory("IBU400", null, 30);
        saved(addMedicine("IBU400", 30));
        bothHave("IBU400", 30);
    }

    @Test
    void anotherNumberIsRefusedAndChangesNothing() {
        inInventory("PCM500", "Medicine", 50);
        for (int typed : new int[]{20, 0}) refused(addMedicine("PCM500", typed), "stock of 50");
        assertTrue(medicines.isEmpty());
        assertEquals(50, items.get("PCM500").getCurrentStock());
    }

    @Test
    void anItemStartsWithTheStockOfThePharmacy() {
        saved(addMedicine("PCM500", 100));
        saved(addItem("PCM500", "Medicine"));
        bothHave("PCM500", 100);
        saved(addMedicine("IBU400", 40));
        saved(addItem("IBU400", ""));
        bothHave("IBU400", 40);
    }

    @Test
    void theyStayTheSameAfterwards() {
        saved(addMedicine("PCM500", 100));
        saved(addItem("PCM500", null));
        stock.change(items.get("PCM500"), 50);
        bothHave("PCM500", 150);
        stock.change(medicines.get("PCM500"), -20);
        bothHave("PCM500", 130);
    }

    @Test
    void differentGoodsNeedDifferentCodes() {
        inInventory("GLUC", "Laboratory Reagents", 12);
        refused(addMedicine("GLUC", null), "another code");
        saved(addMedicine("NS500", 100));
        refused(addItem("NS500", "Consumables"), "another code");
        assertEquals(1, medicines.size());
        assertEquals(1, items.size());
    }

    @Test
    void aCodeOfItsOwnStartsAsTyped() {
        saved(addMedicine("PCM500", 25));
        saved(addMedicine("IBU400", null));
        saved(addItem("GLOVES", "Consumables"));
        assertEquals(25, medicines.get("PCM500").getStock());
        assertEquals(0, medicines.get("IBU400").getStock());
        assertEquals(0, items.get("GLOVES").getCurrentStock());
    }

    @Test
    void smallLettersAndSpacesMakeNoOtherCode() {
        saved(addMedicine("PCM500", 100));
        saved(addItem(" pcm500 ", "Medicine"));
        bothHave("PCM500", 100);
        refused(addMedicine("pcm500", null), "already exists");
        refused(addItem("Pcm500", "Medicine"), "already exists");
        refused(addMedicine(" ", null), "required");
        refused(addItem(null, "Medicine"), "required");
    }

    @Test
    void twoAtTheSameMomentTakeTurns() {
        addMedicine("PCM500", null);
        addItem("PCM500", "Medicine");
        InOrder order = inOrder(locks, medicineRepo, itemRepo);
        order.verify(locks).stock(List.of("PCM500"));
        order.verify(medicineRepo).existsByMedicineCode("PCM500");
        order.verify(itemRepo).findByItemCode("PCM500");
        order.verify(locks).stock(List.of("PCM500"));
        order.verify(itemRepo).existsByItemCode("PCM500");
        order.verify(medicineRepo).findByMedicineCode("PCM500");
    }

    @Test
    void theListOfCommonDrugsFollowsTheSameRule() {
        inInventory("PCM500", "Medicine", 50);
        inInventory("IBU400", "Consumables", 7);
        saved(pharmacy.seed());
        bothHave("PCM500", 50);
        assertFalse(medicines.containsKey("IBU400"));
        assertEquals(100, medicines.get("PCM1G").getStock());
    }

    private void inInventory(String code, String category, int stock) {
        InventoryItem item = new InventoryItem();
        item.setItemCode(code);
        item.setItemName("Item " + code);
        item.setCategory(category);
        item.setCurrentStock(stock);
        items.put(code, item);
    }

    private ResponseEntity<?> addMedicine(String code, Integer stock) {
        Medicine medicine = new Medicine();
        medicine.setMedicineCode(code);
        medicine.setMedicineName("Medicine " + code);
        medicine.setStock(stock);
        return pharmacy.create(medicine);
    }

    private ResponseEntity<?> addItem(String code, String category) {
        InventoryItem item = new InventoryItem();
        item.setItemCode(code);
        item.setItemName("Item " + code);
        item.setCategory(category);
        return inventory.create(item);
    }

    private void bothHave(String code, int stock) {
        assertEquals(stock, medicines.get(code).getStock());
        assertEquals(stock, items.get(code).getCurrentStock());
    }

    private static void saved(ResponseEntity<?> answer) { assertEquals(200, answer.getStatusCode().value(), () -> String.valueOf(answer.getBody())); }

    private static void refused(ResponseEntity<?> answer, String why) {
        assertTrue(answer.getStatusCode().is4xxClientError(), () -> String.valueOf(answer.getStatusCode()));
        assertTrue(String.valueOf(answer.getBody()).contains(why), () -> String.valueOf(answer.getBody()));
    }
}
