package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name = "ot_post_anesthesia")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtPostAnesthesia extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 100)
    private String anesthesiologist;

    @Column(length = 50)
    private String airwayStatus; // PATENT, MAINTAINED, PROTECTED

    @Column(length = 30)
    private String consciousnessLevel; // ALERT, DROWSY, SEDATED, UNCONSCIOUS

    private Integer painScore;

    private Boolean nausea;
    private Boolean vomiting;
    private Boolean shivering;
    private Boolean hypotension;
    private Boolean desaturation;

    @Column(columnDefinition = "TEXT")
    private String complications;

    @Column(length = 30)
    private String decision; // FIT_FOR_WARD, FIT_FOR_ICU, REQUIRES_VENTILATOR, NEEDS_MONITORING

    private LocalDateTime assessmentTime;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
