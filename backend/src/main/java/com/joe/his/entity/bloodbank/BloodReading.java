package com.joe.his.entity.bloodbank;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** The vital signs of the patient while the blood runs. */
@Entity
@Table(name = "blood_readings")
@Getter @Setter @NoArgsConstructor
public class BloodReading extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "match_id", nullable = false)
    @JsonIgnore
    private BloodMatch match;

    @Column(nullable = false)
    private LocalDateTime recordedAt;

    @Column(length = 100)
    private String recordedBy;

    private Double temperature;
    private Integer pulse;
    private Integer systolic;
    private Integer diastolic;
    private Integer respiratoryRate;
    private Integer spo2;

    @Column(length = 200)
    private String note;
}
