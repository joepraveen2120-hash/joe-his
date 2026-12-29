package com.joe.his.controller;

import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.entity.pharmacy.PharmacyOrder;
import com.joe.his.entity.pharmacy.PharmacyOrderItem;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.PharmacyOrderRepository;
import com.joe.his.service.Locks;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.Stock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** A cancelled order stays cancelled, also when another screen still shows its old buttons. */
class CancelledOrderTest {

    private final PharmacyOrderRepository orders = mock(PharmacyOrderRepository.class);
    private final Stock stock = mock(Stock.class);
    private final PharmacyController pharmacy = new PharmacyController(orders, mock(MedicineRepository.class), mock(PatientRepository.class),
            mock(DoctorRepository.class), stock, mock(Locks.class), mock(RecordNumbers.class));
    private final PharmacyOrder order = new PharmacyOrder();
    private final Medicine medicine = new Medicine();

    @BeforeEach
    void anOrderOfTenTablets() {
        medicine.setMedicineCode("PCM500");
        PharmacyOrderItem item = new PharmacyOrderItem();
        item.setMedicine(medicine);
        item.setQuantityPrescribed(10);
        order.getItems().add(item);
        when(orders.findById(1L)).thenReturn(Optional.of(order));
    }

    @Test
    void canNeitherBeVerifiedNorDispensed() {
        order.setStatus(PharmacyOrder.Status.VERIFIED);
        assertEquals(200, pharmacy.cancel(1L).getStatusCode().value());
        for (ResponseEntity<?> answer : List.of(pharmacy.verify(1L, Map.of()), pharmacy.dispense(1L, Map.of()))) {
            assertEquals(400, answer.getStatusCode().value());
            assertTrue(String.valueOf(answer.getBody()).contains("cancelled"));
        }
        assertEquals(PharmacyOrder.Status.CANCELLED, order.getStatus());
        verifyNoInteractions(stock);
    }

    @Test
    void anyOtherOrderIsDispensedOnce() {
        assertEquals(200, pharmacy.verify(1L, Map.of()).getStatusCode().value());
        assertEquals(200, pharmacy.dispense(1L, Map.of()).getStatusCode().value());
        assertEquals(400, pharmacy.dispense(1L, Map.of()).getStatusCode().value());
        assertEquals(400, pharmacy.cancel(1L).getStatusCode().value());
        assertEquals(PharmacyOrder.Status.DISPENSED, order.getStatus());
        verify(stock, times(1)).change(medicine, -10);
    }
}
