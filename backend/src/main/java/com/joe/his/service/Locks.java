package com.joe.his.service;

import com.joe.his.entity.bloodbank.BloodUnit;
import com.joe.his.entity.master.Bed;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Collection;

/**
 * Makes simultaneous changes to the same patient or bed take turns. A lock is held until the transaction ends.
 * Always lock the patient first, then the bed, the blood, the pharmacy order, the stock and last the numbers,
 * so two transactions cannot wait for each other.
 */
@Component
@RequiredArgsConstructor
public class Locks {

    private static final int PATIENT = 4210, BED = 4211, TASK = 4212, NUMBERS = 4213, STOCK = 4214, PHARMACY_ORDER = 4215, ANALYSER = 4216, DOCTOR = 4217, THEATRE = 4218, BLOOD = 4219;
    /** Limits how many locks a change of all stock needs; codes that share a group just take turns. */
    private static final int STOCK_GROUPS = 1024;

    private final EntityManager em;

    public void patient(Long patientId) { lock(PATIENT, patientId); }

    /** @return the record as the previous change left it */
    public <T> T patient(Long patientId, T record) {
        patient(patientId);
        em.refresh(record);
        return record;
    }

    public Bed bed(Bed bed) {
        lock(BED, bed.getId());
        em.refresh(bed);
        return bed;
    }

    /** Lock before reading the order. */
    public void pharmacyOrder(Long orderId) { lock(PHARMACY_ORDER, orderId); }

    /** Item or medicine codes; always locked in the same order. Use {@link Stock} to change stock. */
    public void stock(Collection<String> codes) {
        codes.stream().map(code -> (long) Math.floorMod(code.hashCode(), STOCK_GROUPS)).distinct().sorted()
                .forEach(group -> lock(STOCK, group));
    }

    /** Bookings with one doctor, and changes of the clinic hours, take turns. */
    public void doctor(Long doctorId) { lock(DOCTOR, doctorId); }

    /** Plans for the rooms of the theatre are made one after the other, so that two operations cannot get the same room. */
    public void theatre() { lock(THEATRE, 0L); }

    /** The units in the fridge of the blood bank are given out one after the other. @return the unit as the previous change left it */
    public BloodUnit blood(BloodUnit unit) {
        lock(BLOOD, 0L);
        em.refresh(unit);
        return unit;
    }

    /** The control values of one analyser are judged one after the other. */
    public void analyser(String name) { lock(ANALYSER, (long) name.toLowerCase().hashCode()); }

    /** For a job that must not run twice at the same time, such as creating missing records when a page opens. */
    public void task(long number) { lock(TASK, number); }

    /** New numbers in this table are given out one save at a time. */
    public void numbers(String table) { lock(NUMBERS, (long) table.hashCode()); }

    private void lock(int group, Long id) {
        em.createNativeQuery("SELECT 1 FROM pg_advisory_xact_lock(:lockGroup, CAST(:id AS integer))")
                .setParameter("lockGroup", group).setParameter("id", id).getSingleResult();
    }
}
