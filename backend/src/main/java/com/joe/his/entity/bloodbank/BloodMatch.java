package com.joe.his.entity.bloodbank;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** One unit for one request: the cross-match, the way to the ward and the transfusion. */
@Entity
@Table(name = "blood_matches")
@Getter @Setter @NoArgsConstructor
public class BloodMatch extends BaseEntity {

    /** REFUSED: does not fit. RESERVED: waits in the bank. FREED: was not needed. ISSUED: in the ward. RUNNING, GIVEN. RETURNED: came back unused. */
    public enum Status { REFUSED, RESERVED, FREED, ISSUED, RUNNING, GIVEN, RETURNED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "request_id", nullable = false)
    @JsonIgnore
    private BloodRequest request;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "unit_id", nullable = false)
    private BloodUnit unit;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Status status;

    /** COMPATIBLE, INCOMPATIBLE, NOT_NEEDED (plasma, platelets) or NOT_DONE (life in danger) */
    @Column(nullable = false, length = 14)
    private String crossmatch;

    @Column(nullable = false)
    private LocalDateTime matchedAt;

    @Column(length = 100)
    private String matchedBy;

    private LocalDateTime reservedUntil;

    @Column(length = 200)
    private String note;

    // ── Out of the bank ───────────────────────────────────

    private LocalDateTime issuedAt;

    @Column(length = 100)
    private String issuedBy;

    @Column(length = 100)
    private String checkedBy;

    @Column(length = 100)
    private String collectedBy;

    /** The doctor who answers for blood without a cross-match */
    @Column(length = 100)
    private String signedBy;

    private LocalDateTime returnedAt;

    @Column(length = 100)
    private String returnedBy;

    @Column(length = 200)
    private String returnReason;

    // ── Transfusion ───────────────────────────────────────

    private LocalDateTime startedAt;

    @Column(length = 100)
    private String startedBy;

    /** The second person at the bed */
    @Column(length = 100)
    private String secondCheck;

    private LocalDateTime endedAt;

    @Column(length = 100)
    private String endedBy;

    /** mL */
    private Integer volumeGiven;

    /** Ended before the bag was empty */
    private Boolean stopped;

    /** NONE, FEVER, ALLERGY, HAEMOLYSIS, OVERLOAD, LUNG, BACTERIA or OTHER */
    @Column(length = 12)
    private String reaction;

    private LocalDateTime reactionAt;

    @Column(length = 500)
    private String reactionNote;

    @Column(length = 500)
    private String reactionTreatment;

    /** What the blood bank found out about the reaction */
    @Column(length = 500)
    private String finding;

    @Column(length = 100)
    private String findingBy;
}
