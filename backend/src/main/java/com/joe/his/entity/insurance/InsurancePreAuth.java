package com.joe.his.entity.insurance;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/** A request to the insurer to approve treatment cost. */
@Entity
@Table(name = "insurance_preauths")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class InsurancePreAuth extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "insurance_case_id", nullable = false)
    @JsonIgnore
    private InsuranceCase insuranceCase;

    @Column(unique = true, nullable = false, length = 30)
    private String requestNumber;

    @Column(nullable = false, length = 20)
    private String type;  // INITIAL, ENHANCEMENT, FINAL

    @Column(columnDefinition = "TEXT")
    private String diagnosis;

    @Column(length = 20)
    private String icd10Code;

    @Column(columnDefinition = "TEXT")
    private String treatmentPlan;

    @Column(length = 100)
    private String treatingDoctor;

    private Integer expectedStayDays;

    @Column(nullable = false)
    private BigDecimal requestedAmount;

    @Column(length = 100)
    private String requestedBy;

    private LocalDateTime requestedAt;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "SUBMITTED";  // SUBMITTED, QUERY, APPROVED, REJECTED, CANCELLED

    private BigDecimal approvedAmount;

    @Column(length = 100)
    private String approvalReference;

    @Column(columnDefinition = "TEXT")
    private String decisionRemarks;

    @Column(length = 100)
    private String decidedBy;

    private LocalDateTime decidedAt;
}
