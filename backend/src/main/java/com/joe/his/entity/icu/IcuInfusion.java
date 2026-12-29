package com.joe.his.entity.icu;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** A running infusion. Rate changes are kept in the titration log. */
@Entity
@Table(name = "icu_infusions")
@Getter @Setter @NoArgsConstructor
public class IcuInfusion extends IcuEntry {

    @Column(nullable = false, length = 100)
    private String drug;

    @Column(length = 30)
    private String category;  // VASOPRESSOR, SEDATIVE, ANALGESIC, INSULIN, ANTICOAGULANT, FLUID, OTHER

    @Column(length = 100)
    private String concentration;

    private Double rate;

    @Column(length = 30)
    private String rateUnit;

    @Column(length = 100)
    private String target;  // e.g. MAP above 65

    private LocalDateTime stoppedAt;

    @Column(length = 100)
    private String stoppedBy;

    @Column(columnDefinition = "TEXT")
    private String titrationLog;
}
