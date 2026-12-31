package com.joe.his.entity.bloodbank;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** A doctor needs blood for a patient. */
@Entity
@Table(name = "blood_requests")
@Getter @Setter @NoArgsConstructor
public class BloodRequest extends BaseEntity {

    public enum Status { OPEN, DONE, CANCELLED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 40)
    private String requestNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id")
    private Doctor doctor;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id")
    private Admission admission;

    private Long emergencyVisitId;

    /** Where the patient lies when there is no bed: the bay in the emergency, the day clinic */
    @Column(length = 80)
    private String place;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Status status = Status.OPEN;

    @Column(nullable = false)
    private LocalDateTime requestedAt;

    @Column(length = 100)
    private String requestedBy;

    /** WHOLE_BLOOD, RED_CELLS, PLASMA, PLATELETS or CRYO */
    @Column(nullable = false, length = 12)
    private String component;

    @Column(nullable = false)
    private Integer units;

    /** ROUTINE, URGENT or EMERGENCY */
    @Column(nullable = false, length = 10)
    private String urgency = "ROUTINE";

    @Column(nullable = false)
    private LocalDateTime neededAt;

    /** Why the patient needs it */
    @Column(nullable = false, length = 300)
    private String indication;

    private Double haemoglobin;
    private Integer platelets;

    /** Earlier transfusions, reactions, pregnancies: all of them can lead to antibodies */
    @Column(length = 300)
    private String earlier;

    /** Irradiated, without white cells, washed … */
    @Column(length = 200)
    private String special;

    /** Who agreed to it: the patient, or a relative with the name */
    @Column(length = 120)
    private String consentBy;

    // ── Sample ────────────────────────────────────────────

    private LocalDateTime sampleTakenAt;

    @Column(length = 100)
    private String sampleTakenBy;

    private LocalDateTime sampleReceivedAt;

    @Column(length = 100)
    private String sampleReceivedBy;

    @Column(length = 5)
    private String cellGroup;

    @Column(length = 5)
    private String serumGroup;

    /** The group of the patient as this sample showed it */
    @Column(length = 5)
    private String bloodGroup;

    /** NEGATIVE or POSITIVE */
    @Column(length = 10)
    private String antibodies;

    @Column(length = 200)
    private String antibodyNote;

    private LocalDateTime groupedAt;

    @Column(length = 100)
    private String groupedBy;

    private LocalDateTime closedAt;

    @Column(length = 300)
    private String closeReason;
}
