package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity @Table(name = "ot_pre_op_assessments")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtPreOpAssessment extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDate assessmentDate;

    private Double weight;
    private Double height;
    private Double temperature;
    private Integer pulse;

    @Column(length = 20)
    private String bloodPressure;

    private Integer spo2;
    private Integer respiratoryRate;

    @Column(length = 10)
    private String bloodGroup;

    @Column(columnDefinition = "TEXT")
    private String allergies;

    @Column(columnDefinition = "TEXT")
    private String diagnosis;

    private Boolean labClearance;

    @Column(columnDefinition = "TEXT")
    private String labClearanceRemarks;

    private Boolean radiologyClearance;

    @Column(columnDefinition = "TEXT")
    private String radiologyClearanceRemarks;

    private Boolean fastingConfirmed;
    private Boolean bloodAvailable;

    @Column(columnDefinition = "TEXT")
    private String fitnessRemarks;

    @Column(length = 100)
    private String assessedBy;

    // Extended fields
    @Column(length = 100)
    private String conductedBy;

    @Column(length = 10)
    private String asaGrade;

    @Column(length = 30)
    private String airwayAssessment;

    @Column(length = 20)
    private String mallampatiScore;

    @Column(length = 30)
    private String mouthOpening;

    @Column(length = 30)
    private String neckMobility;

    @Column(length = 30)
    private String dentition;

    @Column(length = 50)
    private String fitForAnesthesia;

    @Column(columnDefinition = "TEXT")
    private String currentMedications;

    @Column(columnDefinition = "TEXT")
    private String previousAnesthesia;

    @Column(columnDefinition = "TEXT")
    private String previousSurgery;

    @Column(columnDefinition = "TEXT")
    private String comorbidities;

    @Column(columnDefinition = "TEXT")
    private String labFindings;

    @Column(columnDefinition = "TEXT")
    private String ecgFindings;

    @Column(columnDefinition = "TEXT")
    private String echoFindings;

    @Column(columnDefinition = "TEXT")
    private String xrayFindings;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
