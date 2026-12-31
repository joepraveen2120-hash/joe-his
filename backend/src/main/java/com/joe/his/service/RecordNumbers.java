package com.joe.his.service;

import com.joe.his.util.HisClock;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.data.repository.CrudRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.function.BiConsumer;

/**
 * Gives new records their number: prefix, day and a running number that continues across days, e.g. LAB-20250131-0042.
 * The running number is the highest one in the table + 1. Saves of the same kind take turns until the
 * transaction ends, which is why the number is only given out together with the save.
 */
@Service
@RequiredArgsConstructor
public class RecordNumbers {

    /** Kinds that share a table share one series, whatever their format. */
    public enum Kind {
        PATIENT("patients", "mrn", "MRN%s%04d"),
        APPOINTMENT("appointments", "appointment_number", "APT%s%04d"),
        CHAT_APPOINTMENT("appointments", "appointment_number", "APT-%s-%04d"),
        LAB_ORDER("lab_orders", "order_number", "LAB-%s-%04d"),
        RADIOLOGY_ORDER("radiology_orders", "order_number", "RAD-%s-%04d"),
        PHARMACY_ORDER("pharmacy_orders", "order_number", "RX-%s-%04d"),
        ADMISSION("admissions", "admission_number", "IP-%s-%04d"),
        IPD_ENCOUNTER("ipd_encounters", "encounter_number", "IP-%s-%03d"),
        PURCHASE_REQUISITION("purchase_requisitions", "pr_number", "PR%s%04d"),
        PURCHASE_ORDER("purchase_orders", "po_number", "PO%s%04d"),
        GOODS_RECEIPT("goods_receipt_notes", "grn_number", "GRN%s%04d"),
        STOCK_ISSUE("stock_issues", "issue_number", "ISS%s%04d"),
        STOCK_RETURN("stock_returns", "return_number", "RET%s%04d"),
        STOCK_TRANSFER("stock_transfers", "transfer_number", "TRF%s%04d"),
        /** Without a day: DOC00042 */
        DOCTOR("doctors", "doctor_id", "DOC%2$05d", "^DOC([0-9]{1,9})$");

        private final String table, column, format, pattern;

        Kind(String table, String column, String format) { this(table, column, format, RUNNING_NUMBER); }

        Kind(String table, String column, String format, String pattern) {
            this.table = table;
            this.column = column;
            this.format = format;
            this.pattern = pattern;
        }
    }

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyyyMMdd");
    /** Letters, day, running number; with or without dashes. */
    private static final String RUNNING_NUMBER = "^[A-Z]+-?[0-9]{8}-?([0-9]{1,9})$";

    private final EntityManager em;
    private final Locks locks;

    /** Numbers the new record with today's date and saves it. */
    @Transactional
    public <T> T save(Kind kind, T record, BiConsumer<T, String> setNumber, CrudRepository<T, ?> repo) {
        return save(kind, HisClock.today(), record, setNumber, repo);
    }

    @Transactional
    public <T> T save(Kind kind, LocalDate day, T record, BiConsumer<T, String> setNumber, CrudRepository<T, ?> repo) {
        locks.numbers(kind.table);
        setNumber.accept(record, String.format(kind.format, day.format(DAY), highest(kind) + 1));
        return repo.save(record);
    }

    /** The highest running number so far. Must stay a separate statement after the lock: only then does it see what the previous save committed. */
    public long highest(Kind kind) {
        Object max = em.createNativeQuery("SELECT COALESCE(MAX(CAST(substring(" + kind.column + ", CAST(:pattern AS text)) AS bigint)), 0) FROM " + kind.table)
                .setParameter("pattern", kind.pattern).getSingleResult();
        return ((Number) max).longValue();
    }
}
