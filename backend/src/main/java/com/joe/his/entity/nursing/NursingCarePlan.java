package com.joe.his.entity.nursing;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "nursing_care_plans")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class NursingCarePlan extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(columnDefinition = "TEXT")
    private String nursingDiagnosis;

    @Column(columnDefinition = "TEXT")
    private String goals;

    @Column(columnDefinition = "TEXT")
    private String interventions;

    @Column(length = 100)
    private String monitoringFrequency;

    @Column(columnDefinition = "TEXT")
    private String precautions;

    @Column(columnDefinition = "TEXT")
    private String specialInstructions;

    @Column(length = 100)
    private String createdBy;

    private LocalDateTime createdDateTime;

    @Column(length = 20)
    private String status = "ACTIVE";
}
