package com.joe.his.entity.icu;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Doctor;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** One ICU episode inside an admission, from the bed request to step-down. */
@Entity
@Table(name = "icu_stays")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class IcuStay extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String stayNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "REQUESTED";  // REQUESTED, ACTIVE, DECLINED, COMPLETED

    // Request from the ward, ER or OT
    @Column(length = 100)
    private String requestedFrom;

    @Column(length = 100)
    private String requestedBy;

    private LocalDateTime requestedAt;

    @Column(length = 20)
    private String priority;  // EMERGENCY, URGENT, ELECTIVE

    @Column(columnDefinition = "TEXT")
    private String reason;

    @Column(columnDefinition = "TEXT")
    private String diagnosis;

    @Column(length = 200)
    private String supportNeeded;  // ventilator, vasopressors, dialysis…

    // Decision
    @Column(length = 100)
    private String decisionBy;

    private LocalDateTime decidedAt;

    @Column(length = 255)
    private String declineReason;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "intensivist_id")
    private Doctor intensivist;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "bed_id")
    private Bed bed;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "previous_bed_id")
    private Bed previousBed;

    private LocalDateTime admittedAt;

    @Column(length = 30)
    private String isolation;  // NONE, CONTACT, DROPLET, AIRBORNE

    @Column(length = 20)
    @Builder.Default
    private String codeStatus = "FULL_CODE";  // FULL_CODE, DNR, DNI, COMFORT_CARE

    // End of stay
    private LocalDateTime endedAt;

    @Column(length = 30)
    private String outcome;  // STEP_DOWN, TRANSFERRED_OUT, DIED, LAMA

    @Column(length = 100)
    private String endedBy;

    @Column(columnDefinition = "TEXT")
    private String transferSummary;

    @Column(columnDefinition = "TEXT")
    private String transferInstructions;
}
