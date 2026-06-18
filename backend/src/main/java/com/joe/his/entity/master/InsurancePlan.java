package com.joe.his.entity.master;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;

@Entity
@Table(name = "insurance_plans")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class InsurancePlan extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String planCode;

    @Column(nullable = false, length = 100)
    private String planName;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "payer_id")
    private Payer payer;

    // INPATIENT, OUTPATIENT, BOTH
    @Column(length = 20)
    private String coverageType;

    private BigDecimal annualLimit;
    private BigDecimal opdLimit;
    private BigDecimal ipdLimit;
    private Double copayPercent;      // patient pays this %
    private Double coveragePercent;   // insurance pays this %

    @Column(length = 500)
    private String exclusions;

    @Column(length = 500)
    private String notes;

    @Column(nullable = false)
    private String status = "ACTIVE";
}
