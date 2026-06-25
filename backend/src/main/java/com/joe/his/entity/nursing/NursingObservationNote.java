package com.joe.his.entity.nursing;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "nursing_observation_notes")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class NursingObservationNote extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDateTime noteDateTime;

    // MORNING / AFTERNOON / EVENING / NIGHT
    @Column(length = 20)
    private String shift;

    @Column(length = 100)
    private String enteredBy;

    @Column(length = 100)
    private String patientCondition;

    @Column(columnDefinition = "TEXT")
    private String observation;

    @Column(columnDefinition = "TEXT")
    private String interventionDone;

    private Boolean doctorInformed;

    @Column(length = 100)
    private String doctorName;

    private LocalDateTime doctorInformedTime;

    @Column(columnDefinition = "TEXT")
    private String planFollowUp;
}
