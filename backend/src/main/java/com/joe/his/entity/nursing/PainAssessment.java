package com.joe.his.entity.nursing;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "pain_assessments")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class PainAssessment extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDateTime assessmentDateTime;

    private Integer painScore;

    @Column(length = 100)
    private String painLocation;

    @Column(length = 50)
    private String painType;

    @Column(length = 20)
    private String severity;

    @Column(length = 200)
    private String painTrigger;

    @Column(columnDefinition = "TEXT")
    private String reliefMeasuresGiven;

    @Column(columnDefinition = "TEXT")
    private String responseToTreatment;

    @Column(length = 100)
    private String recordedBy;
}
