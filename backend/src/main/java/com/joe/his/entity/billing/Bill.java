package com.joe.his.entity.billing;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "bills")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Bill extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String billNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @Column(length = 20)
    private String admissionNumber;

    private LocalDateTime billDate;

    @OneToMany(mappedBy = "bill", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id")
    @Builder.Default
    private List<BillItem> items = new ArrayList<>();

    private BigDecimal subtotal = BigDecimal.ZERO;
    private BigDecimal discount = BigDecimal.ZERO;
    private BigDecimal tax = BigDecimal.ZERO;
    private BigDecimal netAmount = BigDecimal.ZERO;
    private BigDecimal paidAmount = BigDecimal.ZERO;
    private BigDecimal balanceAmount = BigDecimal.ZERO;

    @Column(length = 50)
    private String paymentMode;

    @Column(length = 100)
    private String transactionNumber;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.PENDING;

    // ── Billing workflow ──────────────────────────────────────────────────────
    // New columns stay nullable: ddl-auto=update cannot add NOT NULL columns to a table that has rows.

    @Column(length = 20)
    private String billType;            // OPD, IPD

    // OPEN = charges still being captured, FINALIZED = locked and ready to settle
    @Column(length = 20)
    private String stage;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id")
    private Admission admission;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "appointment_id")
    private Appointment appointment;

    /** The visit in the emergency department that this bill is for, when there is neither a stay nor an appointment. */
    @Column(length = 30)
    private String emergencyNumber;

    @Column(length = 50)
    private String payer;

    // Bill-level discount; "discount" above is this plus the line discounts
    private BigDecimal concession;

    @Column(length = 255)
    private String concessionReason;

    @Column(length = 100)
    private String concessionApprovedBy;

    // Net amount splits into what the insurer owes and what the patient owes
    private BigDecimal insuranceAmount;
    private BigDecimal patientPayable;
    private BigDecimal patientPaid;
    private BigDecimal patientBalance;  // negative = refund due to the patient

    private LocalDateTime finalizedAt;

    @Column(length = 100)
    private String finalizedBy;

    @Column(length = 255)
    private String cancelReason;

    @Column(columnDefinition = "TEXT")
    private String remarks;

    public enum Status { PENDING, PARTIAL, PAID, CANCELLED }
}

