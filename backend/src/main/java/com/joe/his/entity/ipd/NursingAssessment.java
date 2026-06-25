package com.joe.his.entity.ipd;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "nursing_assessments")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class NursingAssessment extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDateTime assessedAt;

    @Column(length = 100)
    private String nurseName;

    private Double temperature;
    private Integer pulse;
    private Integer respiratoryRate;

    @Column(length = 20)
    private String bloodPressure;

    private Double spo2;
    private Integer painScore;
    private Double height;
    private Double weight;
    private Double bmi;

    private Boolean allergyConfirmed;

    @Column(columnDefinition = "TEXT")
    private String allergyDetails;

    private Integer fallRiskScore;
    private Integer bradenScore;

    @Column(length = 50)
    private String dietType;

    @Column(length = 50)
    private String mobilityStatus;

    @Column(length = 50)
    private String isolationStatus;

    private Boolean ivLinePresent;
    private Boolean catheterPresent;
    private Boolean drainPresent;

    @Column(length = 100)
    private String patientCondition;

    @Column(length = 100)
    private String sourceLocation;

    @Column(length = 100)
    private String attendantName;

    @Column(length = 50)
    private String attendantRelation;

    @Column(length = 15)
    private String attendantPhone;

    @Column(columnDefinition = "TEXT")
    private String handoverNotes;

    @Column(columnDefinition = "TEXT")
    private String nursingNotes;

    @Column(length = 20)
    private String status = "COMPLETED";
}
