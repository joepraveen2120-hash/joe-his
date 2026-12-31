package com.joe.his.entity.bloodbank;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** One bag in the fridge. */
@Entity
@Table(name = "blood_units")
@Getter @Setter @NoArgsConstructor
public class BloodUnit extends BaseEntity {

    /** QUARANTINE: the tests are not finished. RESERVED: for one patient. ISSUED: has left the bank. */
    public enum Status { QUARANTINE, AVAILABLE, RESERVED, ISSUED, TRANSFUSED, DISCARDED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 60)
    private String unitNumber;

    /** Empty when it came from another blood bank. The wards must not learn who gave it. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "donation_id")
    @JsonIgnore
    private BloodDonation donation;

    /** WHOLE_BLOOD, RED_CELLS, PLASMA, PLATELETS or CRYO */
    @Column(nullable = false, length = 12)
    private String component;

    @Column(length = 5)
    private String bloodGroup;

    /** mL */
    private Integer volume;

    @Column(nullable = false)
    private LocalDateTime collectedAt;

    @Column(nullable = false)
    private LocalDateTime expiresAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private Status status = Status.QUARANTINE;

    /** The other blood bank it came from */
    @Column(length = 150)
    private String source;

    /** Fridge and shelf */
    @Column(length = 60)
    private String storedIn;

    private LocalDateTime discardedAt;

    @Column(length = 100)
    private String discardedBy;

    @Column(length = 200)
    private String discardReason;
}
