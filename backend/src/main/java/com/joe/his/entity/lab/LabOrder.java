package com.joe.his.entity.lab;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "lab_orders")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class LabOrder extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String orderNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id", nullable = true)
    private Doctor doctor;

    @Column(length = 100)
    private String testCategory;

    @Column(nullable = false, length = 100)
    private String testName;

    @Column(length = 10)
    private String priority = "ROUTINE";

    @Column(length = 500)
    private String clinicalNotes;

    // ── Billing ──────────────────────────────────────────────────────────────
    @Column(length = 20)
    private String billingType;           // CASH | INSURANCE

    @Column(length = 100)
    private String insuranceProvider;

    @Column(length = 100)
    private String authorizationCode;

    // ── Sample collection ─────────────────────────────────────────────────────
    @Column(length = 50)
    private String sampleType;

    private LocalDateTime collectionDate;

    @Column(length = 100)
    private String collectedBy;

    @Column(length = 50)
    private String barcode;

    @Column(length = 50)
    private String specimenNumber;

    // ── Sample receipt ────────────────────────────────────────────────────────
    private LocalDateTime receivedAt;

    @Column(length = 100)
    private String receivedBy;

    @Column(length = 50)
    private String sampleCondition;       // ACCEPTABLE | HEMOLYZED | INSUFFICIENT | WRONG_CONTAINER | LEAKING

    @Column(length = 300)
    private String rejectionReason;

    private LocalDateTime rejectedAt;

    // ── Processing / Testing ──────────────────────────────────────────────────
    @Column(length = 100)
    private String processingMethod;      // CENTRIFUGATION | ALIQUOTING | etc.

    @Column(length = 100)
    private String analyzerUsed;

    private LocalDateTime testStartedAt;

    // ── Result ────────────────────────────────────────────────────────────────
    @Column(columnDefinition = "TEXT")
    private String result;

    @Column(columnDefinition = "TEXT")
    private String unit;

    @Column(columnDefinition = "TEXT")
    private String referenceRange;

    @Column(columnDefinition = "TEXT")
    private String remarks;

    private LocalDateTime resultEnteredAt;

    @Column(length = 100)
    private String resultEnteredBy;

    // ── Technical verification ────────────────────────────────────────────────
    @Column(length = 100)
    private String technician;

    private LocalDateTime techVerifiedAt;

    @Column(columnDefinition = "TEXT")
    private String techNotes;

    // ── Medical validation ────────────────────────────────────────────────────
    @Column(length = 100)
    private String pathologist;

    private LocalDateTime medValidatedAt;

    @Column(columnDefinition = "TEXT")
    private String validationNotes;

    // ── Approval & release ────────────────────────────────────────────────────
    @Column(length = 100)
    private String approvedBy;

    private LocalDateTime approvedAt;

    private LocalDateTime releasedAt;

    // ── Doctor review ─────────────────────────────────────────────────────────
    private LocalDateTime doctorReviewedAt;

    @Column(length = 300)
    private String doctorReviewNotes;

    // ── Critical value ────────────────────────────────────────────────────────
    private Boolean isCritical = false;

    @Column(length = 300)
    private String criticalMessage;

    private LocalDateTime criticalAcknowledgedAt;

    @Column(length = 100)
    private String criticalAcknowledgedBy;

    /** Who made the call, when the laboratory told the ward. */
    @Column(length = 100)
    private String criticalToldBy;

    // ── Status ────────────────────────────────────────────────────────────────
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.ORDERED;

    public enum Status {
        ORDERED,
        PENDING_PAYMENT,
        AUTHORIZED,
        COLLECTION_PENDING,
        COLLECTED,
        LABELED,
        RECEIVED,
        REJECTED,
        PROCESSING,
        TESTING,
        RESULT_ENTERED,
        VERIFIED,
        VALIDATED,
        APPROVED,
        RELEASED
    }
}
