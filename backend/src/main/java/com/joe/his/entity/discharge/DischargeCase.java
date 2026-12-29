package com.joe.his.entity.discharge;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.master.Bed;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** The discharge process of one admission, from the doctor's order to the empty bed. */
@Entity
@Table(name = "discharge_cases")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class DischargeCase extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String caseNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "IN_PROGRESS";  // IN_PROGRESS, COMPLETED, CANCELLED

    // Order
    @Column(nullable = false, length = 50)
    private String dischargeType;  // REGULAR, AGAINST_MEDICAL_ADVICE, TRANSFERRED, EXPIRED, ABSCONDED

    @Column(length = 100)
    private String orderedBy;

    private LocalDateTime orderedAt;

    private LocalDateTime plannedAt;

    @Column(columnDefinition = "TEXT")
    private String reason;

    // Summary approval; the summary itself is in discharge_summaries
    @Column(length = 100)
    private String summaryApprovedBy;

    private LocalDateTime summaryApprovedAt;

    // Counselling
    private Boolean medicinesExplained;

    private Boolean dietExplained;

    private Boolean followUpExplained;

    private Boolean warningSignsExplained;

    private Boolean documentsHandedOver;

    @Column(length = 100)
    private String counselledPerson;

    @Column(length = 50)
    private String counselledRelation;

    @Column(length = 100)
    private String counselledBy;

    private LocalDateTime counselledAt;

    @Column(columnDefinition = "TEXT")
    private String counsellingRemarks;

    // Against medical advice
    private Boolean lamaFormSigned;

    @Column(length = 100)
    private String lamaWitness;

    // Referral to another hospital
    @Column(length = 200)
    private String referredTo;

    @Column(length = 50)
    private String transportMode;

    // Death
    private LocalDateTime deathAt;

    @Column(columnDefinition = "TEXT")
    private String causeOfDeath;

    @Column(length = 50)
    private String deathCertificateNumber;

    @Column(length = 100)
    private String bodyHandedTo;

    @Column(length = 50)
    private String bodyHandedRelation;

    private Boolean medicoLegal;

    // Gate pass and exit
    @Column(length = 30)
    private String gatePassNumber;

    @Column(length = 100)
    private String gatePassBy;

    private LocalDateTime gatePassAt;

    @Column(length = 100)
    private String escortName;

    @Column(length = 100)
    private String exitedBy;

    private LocalDateTime exitedAt;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "released_bed_id")
    private Bed releasedBed;

    @Column(length = 100)
    private String bedCleanedBy;

    private LocalDateTime bedCleanedAt;

    @Column(length = 255)
    private String cancelReason;
}
