package com.joe.his.entity.bloodbank;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Stream;

/** One visit of a donor: the check, the bag, the tests. */
@Entity
@Table(name = "blood_donations")
@Getter @Setter @NoArgsConstructor
public class BloodDonation extends BaseEntity {

    /** CHECKED: may give. REFUSED: not today. TAKEN: the bag waits for its tests. TESTED: waits for the release. RELEASED: the units may be used. REJECTED: the bag was thrown away. */
    public enum Status { CHECKED, REFUSED, TAKEN, TESTED, RELEASED, REJECTED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Stands on the bag and on every unit made of it. */
    @Column(unique = true, nullable = false, length = 40)
    private String donationNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "donor_id", nullable = false)
    private BloodDonor donor;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Status status = Status.CHECKED;

    /** VOLUNTARY, or REPLACEMENT for the blood a patient got */
    @Column(nullable = false, length = 12)
    private String kind = "VOLUNTARY";

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id")
    private Patient forPatient;

    // ── Check of the donor ────────────────────────────────

    @Column(nullable = false)
    private LocalDateTime checkedAt;

    @Column(length = 100)
    private String checkedBy;

    private Double weight;
    private Double haemoglobin;
    private Integer systolic;
    private Integer diastolic;
    private Integer pulse;
    private Double temperature;

    /** The questions answered with yes; see BloodRules */
    @JdbcTypeCode(SqlTypes.JSON)
    private List<String> answers;

    @Column(length = 500)
    private String refuseReason;

    // ── The bag ───────────────────────────────────────────

    /** 350 or 450 mL */
    private Integer volume;

    private LocalDateTime takenAt;

    @Column(length = 100)
    private String takenBy;

    /** How the donor felt, when it was not good */
    @Column(length = 200)
    private String donorReaction;

    // ── Tests ─────────────────────────────────────────────

    /** Found on the cells and in the serum; both must agree */
    @Column(length = 5)
    private String cellGroup;

    @Column(length = 5)
    private String serumGroup;

    /** NEGATIVE or POSITIVE */
    @Column(length = 10)
    private String antibodies;

    @Column(length = 10)
    private String hiv;

    @Column(length = 10)
    private String hepatitisB;

    @Column(length = 10)
    private String hepatitisC;

    @Column(length = 10)
    private String syphilis;

    @Column(length = 10)
    private String malaria;

    private LocalDateTime testedAt;

    @Column(length = 100)
    private String testedBy;

    private LocalDateTime releasedAt;

    @Column(length = 100)
    private String releasedBy;

    @Column(length = 300)
    private String rejectReason;

    @JsonIgnore
    public boolean isInfected() { return Stream.of(hiv, hepatitisB, hepatitisC, syphilis, malaria).anyMatch("POSITIVE"::equals); }
}
