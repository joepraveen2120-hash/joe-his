package com.joe.his.entity.lab;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;

/** A control: a sample with a known value that is measured every day to see whether the analyser still measures right. A new lot is a new control. */
@Entity
@Table(name = "lab_controls")
@Getter @Setter @NoArgsConstructor
public class LabControl extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** The value it checks, by the name in the catalogue, like Potassium. */
    @Column(nullable = false, length = 60)
    private String analyte;

    @Column(length = 30)
    private String unit;

    @Column(nullable = false, length = 100)
    private String analyser;

    @Column(nullable = false, length = 100)
    private String material;

    @Column(nullable = false)
    private Integer level = 1;

    @Column(nullable = false, length = 50)
    private String lotNumber;

    private LocalDate expiryDate;

    /** What the control should give, and how far a value is usually away from it. */
    @Column(nullable = false)
    private Double target;

    @Column(nullable = false)
    private Double sd;
}
