package com.joe.his.entity.ipd;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "ipd_vitals")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class IpdVitals extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDateTime recordedAt;

    @Column(length = 100)
    private String recordedBy;

    private Double temperature;
    private Integer pulse;
    private Integer respiratoryRate;
    private Integer bloodPressureSystolic;
    private Integer bloodPressureDiastolic;
    private Double spo2;
    private Integer painScore;
    private Double bloodSugar;
    private Double weight;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
