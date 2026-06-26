package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name = "ot_recovery_records")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtRecovery extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDateTime recordedAt;

    private Integer bloodPressureSystolic;
    private Integer bloodPressureDiastolic;
    private Integer pulse;
    private Integer respiratoryRate;
    private Double temperature;
    private Integer painScore;
    private Integer spo2;

    @Column(length = 30)
    private String consciousness; // ALERT, VERBAL, PAIN, UNRESPONSIVE

    @Column(length = 100)
    private String drainStatus;

    @Column(length = 50)
    private String bleeding; // NONE, MINIMAL, MODERATE, SEVERE

    private Integer aldretteScore;

    @Column(length = 100)
    private String recordedBy;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
