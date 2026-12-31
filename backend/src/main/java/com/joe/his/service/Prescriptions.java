package com.joe.his.service;

import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.entity.pharmacy.PharmacyOrder;
import com.joe.his.entity.pharmacy.PharmacyOrderItem;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.PharmacyOrderRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;

import static com.joe.his.util.BodyMapper.str;

/** Turns the lines of a prescription, as the page writes them, into an order for the pharmacy. */
@Service
@RequiredArgsConstructor
public class Prescriptions {

    private final PharmacyOrderRepository orders;
    private final MedicineRepository medicines;
    private final RecordNumbers numbers;

    /** @param rows drugName, strength, quantity, directions ("how often | how long"), indication
     *  @return the order, or null when no line names a medicine */
    @Transactional
    public PharmacyOrder send(Patient patient, Doctor doctor, String about, List<Map<String, Object>> rows) {
        PharmacyOrder order = new PharmacyOrder();
        order.setPatient(patient);
        order.setDoctor(doctor);
        order.setNotes(about);
        order.setStatus(PharmacyOrder.Status.PENDING);
        fill(order, rows);
        return order.getItems().isEmpty() ? null : numbers.save(RecordNumbers.Kind.PHARMACY_ORDER, order, PharmacyOrder::setOrderNumber, orders);
    }

    /** Replaces the medicines of an order that nobody has verified yet. */
    public void fill(PharmacyOrder order, List<Map<String, Object>> rows) {
        List<Medicine> known = medicines.findAll();
        order.getItems().clear();
        for (Map<String, Object> row : rows) {
            String name = str(row, "drugName");
            if (name == null) continue;
            PharmacyOrderItem item = new PharmacyOrderItem();
            item.setOrder(order);
            item.setMedicineName(name);
            item.setDose(str(row, "strength"));
            item.setInstructions(str(row, "indication"));
            String directions = str(row, "directions");
            if (directions != null && directions.contains("|")) {
                String[] parts = directions.split("\\|", 2);
                item.setFrequency(parts[0].trim());
                item.setDuration(parts[1].trim());
            } else item.setFrequency(directions);
            item.setQuantityPrescribed(amount(str(row, "quantity")));
            known.stream().filter(m -> m.getMedicineName().equalsIgnoreCase(name)).findFirst().ifPresent(m -> {
                item.setMedicine(m);
                item.setUnitPrice(m.getSellingPrice() != null ? m.getSellingPrice() : m.getUnitPrice());
            });
            order.getItems().add(item);
        }
    }

    /** The number at the start: "10 tablets" is 10. Without one it is 1. */
    private static int amount(String text) {
        if (text == null) return 1;
        try { return Integer.parseInt(text.split("\\s+")[0]); }
        catch (NumberFormatException e) { return 1; }
    }
}
