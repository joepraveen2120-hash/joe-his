package com.joe.his.entity.billing;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** One money movement on a bill. Rows are never edited or deleted; mistakes are corrected with a refund. */
@Entity
@Table(name = "bill_payments")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class BillPayment extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "bill_id", nullable = false)
    @JsonIgnore
    private Bill bill;

    @Column(unique = true, nullable = false, length = 30)
    private String receiptNumber;

    // ADVANCE, RECEIPT, REFUND        — patient money
    // INSURANCE, TDS, WRITE_OFF       — how the insurer's share was closed
    @Column(nullable = false, length = 20)
    private String kind;

    @Column(nullable = false)
    private BigDecimal amount;

    @Column(length = 20)
    private String mode;                // CASH, CARD, UPI, NEFT, CHEQUE

    @Column(length = 100)
    private String reference;

    @Column(length = 100)
    private String receivedBy;

    @Column(nullable = false)
    private LocalDateTime paidAt;

    @Column(length = 255)
    private String remarks;
}
