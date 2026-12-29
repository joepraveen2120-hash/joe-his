package com.joe.his.entity.insurance;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.master.InsurancePlan;
import com.joe.his.entity.master.Payer;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

/** One cashless case per admission, from eligibility check to claim settlement. */
@Entity
@Table(name = "insurance_cases")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class InsuranceCase extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String caseNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "payer_id")
    private Payer payer;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "plan_id")
    private InsurancePlan plan;

    @Column(length = 100)
    private String tpaName;

    @Column(length = 50)
    private String policyNumber;

    @Column(length = 50)
    private String memberId;

    @Column(length = 100)
    private String policyHolder;

    @Column(length = 30)
    private String relationToPatient;

    private LocalDate policyValidTo;

    private BigDecimal sumInsured;

    private BigDecimal availableBalance;  // left on the policy for this year

    private BigDecimal copayPercent;

    private BigDecimal roomRentLimit;  // per day

    @Column(nullable = false, length = 30)
    @Builder.Default
    private String status = "OPEN";  // OPEN, CLAIM_SUBMITTED, CLAIM_APPROVED, CLAIM_REJECTED, SETTLED, CLOSED, CANCELLED

    // Eligibility check with the insurer
    @Column(length = 20)
    private String eligibilityStatus;  // PENDING, ELIGIBLE, NOT_ELIGIBLE

    @Column(length = 50)
    private String eligibilityReference;

    @Column(columnDefinition = "TEXT")
    private String eligibilityNotes;

    @Column(length = 100)
    private String eligibilityCheckedBy;

    private LocalDateTime eligibilityCheckedAt;

    private BigDecimal approvedAmount;  // sum approved so far; drives the insurer's share on the bill

    // Claim
    @Column(length = 50)
    private String claimNumber;

    private BigDecimal claimAmount;

    private LocalDateTime claimSubmittedAt;

    @Column(length = 100)
    private String claimSubmittedBy;

    private BigDecimal claimApprovedAmount;

    private LocalDateTime claimDecidedAt;

    @Column(columnDefinition = "TEXT")
    private String claimRemarks;

    // Settlement
    private BigDecimal settledAmount;

    private BigDecimal tdsAmount;  // tax the insurer deducted at source

    private BigDecimal disallowedAmount;

    @Column(length = 30)
    private String disallowedAction;  // WRITE_OFF, RECOVER_FROM_PATIENT

    @Column(length = 100)
    private String settlementReference;

    private LocalDateTime settledAt;

    private LocalDateTime closedAt;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
