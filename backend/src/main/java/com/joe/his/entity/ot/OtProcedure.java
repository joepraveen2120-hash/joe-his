package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name = "ot_procedures")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtProcedure extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 200)
    private String procedureName;

    @Column(length = 100)
    private String primarySurgeon;

    @Column(length = 100)
    private String assistantSurgeon;

    @Column(length = 100)
    private String scrubNurse;

    @Column(length = 100)
    private String circulatingNurse;

    @Column(length = 100)
    private String anesthesiologist;

    private LocalDateTime startTime;
    private LocalDateTime endTime;

    @Column(columnDefinition = "TEXT")
    private String diagnosisOnTable;

    @Column(columnDefinition = "TEXT")
    private String procedureDetails;

    private Integer bloodLossMl;

    @Column(columnDefinition = "TEXT")
    private String complications;

    private Boolean specimenSent;

    @Column(columnDefinition = "TEXT")
    private String specimenDetails;

    @Column(length = 30)
    private String procedureStatus; // IN_PROGRESS, COMPLETED, ABORTED

    @Column(length = 30)
    private String outcome; // SUCCESSFUL, COMPLICATED, ABORTED

    @Column(length = 50)
    private String patientConditionAtEnd;

    // Extended fields
    @Column(length = 100)
    private String surgeon;

    @Column(length = 100)
    private String approach;

    @Column(length = 50)
    private String position;

    private java.time.LocalDateTime skinIncisionTime;
    private java.time.LocalDateTime closureTime;

    private Integer urineOutputMl;
    private Integer fluidIn;
    private Integer fluidOut;

    @Column(columnDefinition = "TEXT")
    private String intraOpFindings;

    private Boolean drainInserted;

    @Column(length = 200)
    private String drainDetails;

    private Boolean packingDone;
    private Boolean electrocauteryUsed;
    private Boolean tourniquet;
    private Integer tourniquetTime;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
