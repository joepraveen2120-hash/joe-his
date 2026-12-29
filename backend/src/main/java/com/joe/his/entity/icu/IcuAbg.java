package com.joe.his.entity.icu;

import jakarta.persistence.*;
import lombok.*;

/** Arterial blood gas with an automatic first reading of the result. */
@Entity
@Table(name = "icu_abg")
@Getter @Setter @NoArgsConstructor
public class IcuAbg extends IcuEntry {

    @Column(nullable = false)
    private Double ph;

    @Column(nullable = false)
    private Double pco2;

    private Double po2;

    @Column(nullable = false)
    private Double hco3;

    private Double baseExcess;

    private Double lactate;

    private Double sodium;

    private Double potassium;

    private Double chloride;

    private Integer fio2;

    private Integer pfRatio;  // PaO2 / FiO2

    private Double anionGap;

    @Column(length = 255)
    private String interpretation;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
