package com.joe.his.entity.icu;

import jakarta.persistence.*;
import lombok.*;

/** Hourly bedside chart. */
@Entity
@Table(name = "icu_flowsheet")
@Getter @Setter @NoArgsConstructor
public class IcuFlowsheet extends IcuEntry {

    private Integer heartRate;

    private Integer systolic;

    private Integer diastolic;

    private Integer map;  // computed from systolic and diastolic

    private Integer cvp;

    private Integer respiratoryRate;

    private Double spo2;

    private Double temperature;

    private Integer gcs;

    private Integer rass;

    private Integer painScore;

    private Double bloodSugar;

    @Column(length = 50)
    private String pupils;

    private Integer intakeMl;

    private Integer urineMl;

    private Integer otherOutputMl;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
