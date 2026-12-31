package com.joe.his.demo;

import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.master.Ward;
import com.joe.his.util.People;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.BeanWrapperImpl;
import org.springframework.stereotype.Component;

import java.util.List;

/** Writes demo records without a repository and a setter call for each of the many chart tables. */
@Component
@RequiredArgsConstructor
class DemoStore {

    private final EntityManager em;

    /** save(new Ward(), "wardCode", "ICU", "capacity", 7) – empty values are skipped. */
    <T> T save(T record, Object... namesAndValues) {
        BeanWrapperImpl bean = new BeanWrapperImpl(record);
        for (int i = 0; i < namesAndValues.length; i += 2)
            if (namesAndValues[i + 1] != null) bean.setPropertyValue((String) namesAndValues[i], namesAndValues[i + 1]);
        em.persist(record);
        return record;
    }

    <T> T find(Class<T> type, Long id) { return em.find(type, id); }

    <T> T ref(Class<T> type, Long id) { return id == null ? null : em.getReference(type, id); }

    String doctorName(Long id) { return People.name(em.find(Doctor.class, id)); }

    /** The newest record of a type for which a field has the given value, or null. */
    Long idBy(Class<?> type, String field, Object value) {
        List<Long> found = em.createQuery("SELECT x.id FROM " + type.getSimpleName() + " x WHERE x." + field + " = :value ORDER BY x.id DESC", Long.class)
                .setParameter("value", value).setMaxResults(1).getResultList();
        return found.isEmpty() ? null : found.get(0);
    }

    Long newest(Class<?> type) {
        return em.createQuery("SELECT MAX(x.id) FROM " + type.getSimpleName() + " x", Long.class).getSingleResult();
    }

    Long bill(DemoStay s) { return idBy(Bill.class, "admission.id", s.admissionId); }

    /** A free bed in the ward, or in another ward of the same kind when it is full. */
    Bed freeBed(DemoRun run, String wardCode) {
        Ward ward = find(Ward.class, run.id("ward", wardCode));
        return em.createQuery("SELECT b FROM Bed b WHERE b.status = 'AVAILABLE' AND b.ward.wardType = :type ORDER BY CASE WHEN b.ward.id = :ward THEN 0 ELSE 1 END, b.id", Bed.class)
                .setParameter("type", ward.getWardType()).setParameter("ward", ward.getId()).setMaxResults(1).getResultStream().findFirst()
                .orElseThrow(() -> new IllegalStateException("No free bed in " + ward.getWardName()));
    }
}
