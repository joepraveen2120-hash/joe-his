package com.joe.his.entity.ipd;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "discharge_summaries")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class DischargeSummary extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false, unique = true)
    private Admission admission;

    @Column(nullable = false)
    private LocalDateTime dischargedAt;

    @Column(length = 50)
    private String dischargeType;   // REGULAR, AGAINST_MEDICAL_ADVICE, ABSCONDED, EXPIRED, TRANSFERRED

    @Column(length = 50)
    private String conditionAtDischarge;  // STABLE, IMPROVED, UNCHANGED, DETERIORATED, EXPIRED

    @Column(columnDefinition = "TEXT")
    private String chiefPresentingComplaints;

    @Column(columnDefinition = "TEXT")
    private String hospitalCourse;

    @Column(columnDefinition = "TEXT")
    private String finalDiagnosis;

    @Column(length = 30)
    private String icd10Code;

    @Column(columnDefinition = "TEXT")
    private String significantFindings;

    @Column(columnDefinition = "TEXT")
    private String proceduresPerformed;

    @Column(columnDefinition = "TEXT")
    private String medicationsOnDischarge;

    @Column(columnDefinition = "TEXT")
    private String followUpInstructions;

    @Column(columnDefinition = "TEXT")
    private String dietaryAdvice;

    @Column(columnDefinition = "TEXT")
    private String activityRestrictions;

    @Column(columnDefinition = "TEXT")
    private String returnToHospitalWarnings;

    private LocalDate followUpDate;

    @Column(columnDefinition = "TEXT")
    private String additionalNotes;

    @Column(length = 30)
    private String generatedBy;  // AI or MANUAL
}
