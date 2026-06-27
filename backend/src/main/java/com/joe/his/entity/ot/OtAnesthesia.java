package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name = "ot_anesthesia_records")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtAnesthesia extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 30)
    private String anesthesiaType; // GENERAL, SPINAL, EPIDURAL, LOCAL, REGIONAL_BLOCK, SEDATION, COMBINED

    private LocalDateTime startTime;
    private LocalDateTime endTime;

    @Column(columnDefinition = "TEXT")
    private String drugsUsed;

    @Column(length = 50)
    private String airwayDevice; // ETT, LMA, MASK, NONE

    @Column(columnDefinition = "TEXT")
    private String monitoringDetails;

    @Column(columnDefinition = "TEXT")
    private String complications;

    @Column(length = 100)
    private String anesthesiologist;

    @Column(columnDefinition = "TEXT")
    private String remarks;

    // Extended fields
    private Integer totalDuration;
    private Integer intubationAttempts;

    @Column(length = 100)
    private String inductionAgent;

    @Column(length = 50)
    private String inductionDose;

    @Column(length = 100)
    private String maintenanceAgent;

    @Column(length = 50)
    private String maintenanceDose;

    @Column(length = 100)
    private String muscleRelaxant;

    @Column(length = 50)
    private String muscleRelaxantDose;

    @Column(length = 50)
    private String airwayManagement;

    @Column(length = 100)
    private String reversalAgent;

    @Column(length = 30)
    private String reversal;
}
