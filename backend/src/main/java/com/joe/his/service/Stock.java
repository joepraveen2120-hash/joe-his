package com.joe.his.service;

import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.function.IntUnaryOperator;

/**
 * The one place that changes stock levels. A medicine's stock is kept twice, in the inventory item and in the medicine
 * with the same code; both start and change together, and simultaneous changes of the same code take turns.
 * Must run in the transaction that saves the receipt, issue or other record behind the change, and before
 * {@link RecordNumbers#save}. A transaction that changes several codes must {@link #lock} them all first.
 * Anything else that saves an existing item or medicine must lock it too, because a save writes the stock column as well.
 */
@Service
@RequiredArgsConstructor
@Transactional(propagation = Propagation.MANDATORY)
public class Stock {

    private final InventoryItemRepository items;
    private final MedicineRepository medicines;
    private final Locks locks;
    private final EntityManager em;

    /** Items and medicines read after this are up to date until the transaction ends; those read before are not. */
    public void lock(Collection<String> codes) { locks.stock(codes); }

    /** Locks the item and brings it up to date. */
    public void lock(InventoryItem item) {
        locks.stock(List.of(item.getItemCode()));
        em.refresh(item);
    }

    /** Locks the medicine and brings it up to date. */
    public void lock(Medicine medicine) {
        locks.stock(List.of(medicine.getMedicineCode()));
        em.refresh(medicine);
    }

    /** The way every new code is written, because the item and the medicine find each other by the exact code. */
    public static String code(String typed) { return typed == null ? "" : typed.strip().toUpperCase(Locale.ROOT); }

    /**
     * Gives a new medicine the stock of the inventory item with the same code, if there is one. Lock the code first.
     * @return why the medicine cannot be saved like this, or null
     */
    public String start(Medicine medicine) {
        String code = medicine.getMedicineCode();
        InventoryItem item = items.findByItemCode(code).orElse(null);
        if (item == null) return null;
        if (isSomethingElse(item))
            return code + " is the code of " + item.getItemName() + " (" + item.getCategory() + ") in the inventory. "
                    + "If this is the same, change its category there to Medicine first. If not, use another code.";
        int there = Objects.requireNonNullElse(item.getCurrentStock(), 0);
        if (medicine.getStock() != null && medicine.getStock() != there)
            return code + " is already in the inventory with a stock of " + there + ". Leave the stock empty to start with " + there
                    + ". If that number is wrong, correct it afterwards with Edit: it then changes in both lists.";
        medicine.setStock(there);
        return null;
    }

    /** The same for a new inventory item, which gets the stock of the medicine with its code. */
    public String start(InventoryItem item) {
        Medicine medicine = medicines.findByMedicineCode(item.getItemCode()).orElse(null);
        if (medicine == null) return null;
        if (isSomethingElse(item))
            return item.getItemCode() + " is the code of the medicine " + medicine.getMedicineName() + ". "
                    + "If this is the same, choose the category Medicine. If not, use another code.";
        item.setCurrentStock(Objects.requireNonNullElse(medicine.getStock(), 0));
        return null;
    }

    /** Without a category it may well be the medicine. */
    private static boolean isSomethingElse(InventoryItem item) {
        return item.getCategory() != null && !item.getCategory().isBlank() && !"Medicine".equalsIgnoreCase(item.getCategory());
    }

    /**
     * Adds to the stock, or takes from it when negative; never below 0.
     * @return the medicine that was changed along with the item, if the item is one
     */
    public Optional<Medicine> change(InventoryItem item, int by) { return update(item, stock -> stock + by); }

    /** The same for a medicine and its inventory item. */
    public void change(Medicine medicine, int by) { update(medicine, stock -> stock + by); }

    /**
     * Sets the stock to a counted or typed number, also where the two differed before; never below 0.
     * Call it before changing anything else on the item.
     * @return the medicine that was changed along with the item, if the item is one
     */
    public Optional<Medicine> set(InventoryItem item, int to) { return update(item, stock -> to); }

    /** The same for a medicine and its inventory item. */
    public void set(Medicine medicine, int to) { update(medicine, stock -> to); }

    private Optional<Medicine> update(InventoryItem item, IntUnaryOperator update) {
        lock(item);
        item.setCurrentStock(apply(update, item.getCurrentStock()));
        Optional<Medicine> medicine = medicines.findByMedicineCode(item.getItemCode());
        medicine.ifPresent(m -> {
            em.refresh(m);
            m.setStock(apply(update, m.getStock()));
        });
        return medicine;
    }

    private void update(Medicine medicine, IntUnaryOperator update) {
        lock(medicine);
        medicine.setStock(apply(update, medicine.getStock()));
        items.findByItemCode(medicine.getMedicineCode()).ifPresent(i -> {
            em.refresh(i);
            i.setCurrentStock(apply(update, i.getCurrentStock()));
        });
    }

    private static int apply(IntUnaryOperator update, Integer stock) {
        return Math.max(0, update.applyAsInt(Objects.requireNonNullElse(stock, 0)));
    }
}
