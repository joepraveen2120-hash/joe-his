package com.joe.his.entity.billing;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "bill_items")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class BillItem extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "bill_id", nullable = false)
    @JsonIgnore
    private Bill bill;

    @Column(nullable = false, length = 100)
    private String serviceCode;

    @Column(nullable = false, length = 100)
    private String serviceName;

    @Column(length = 50)
    private String serviceCategory;

    private Integer quantity = 1;
    private BigDecimal unitCost = BigDecimal.ZERO;
    private BigDecimal discount = BigDecimal.ZERO;
    private BigDecimal tax = BigDecimal.ZERO;
    private BigDecimal netAmount = BigDecimal.ZERO;

    // ── Charge capture ────────────────────────────────────────────────────────
    // Where the charge came from. The pair is what stops the same lab test, bed day or
    // medicine from being billed twice. MANUAL lines have no source id.
    @Column(length = 20)
    private String sourceType;          // BED, VISIT, EMERGENCY, REFERRAL, LAB, RADIOLOGY, PHARMACY, OT, ICU, NURSING, BLOOD, MANUAL

    @Column(length = 60)
    private String sourceId;

    private LocalDate serviceDate;

    @Column(length = 100)
    private String department;

    private Boolean priceConfirmed;     // false = no price in the masters; blocks finalizing
    private Boolean edited;             // changed by billing staff; charge refresh leaves it alone
}

