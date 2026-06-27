package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;

@Entity @Table(name = "ot_pre_anesthesia")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtPreAnesthesia extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 100)
    private String anesthesiologist;

    @Column(length = 10)
    private String asaClassification; // I, II, III, IV, V, VI

    @Column(columnDefinition = "TEXT")
    private String airwayAssessment;

    @Column(columnDefinition = "TEXT")
    private String previousAnesthesiaHistory;

    @Column(columnDefinition = "TEXT")
    private String drugAllergies;

    @Column(columnDefinition = "TEXT")
    private String medicalHistory;

    @Column(length = 20)
    private String fastingStatus; // FASTED, NOT_FASTED, PARTIAL

    @Column(columnDefinition = "TEXT")
    private String anesthesiaPlan;

    @Column(length = 30)
    private String fitnessStatus; // FIT, FIT_WITH_OPTIMIZATION, UNFIT

    @Column(columnDefinition = "TEXT")
    private String fitnessRemarks;

    // Extended fields
    @Column(length = 30)
    private String plannedAnesthesiaType;

    private java.time.LocalDate assessmentDate;
    private Integer fastingDuration;

    @Column(length = 30)
    private String ivAccess;

    @Column(length = 100)
    private String ivAccessSite;

    @Column(columnDefinition = "TEXT")
    private String alternativePlan;

    @Column(columnDefinition = "TEXT")
    private String premedication;

    @Column(columnDefinition = "TEXT")
    private String regionalAnesthesiaPlan;

    private Boolean anticipatedDifficultAirway;
    private Boolean rapidSequenceInduction;
    private Boolean equipmentChecked;
    private Boolean machineChecked;
    private Boolean drugsChecked;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
