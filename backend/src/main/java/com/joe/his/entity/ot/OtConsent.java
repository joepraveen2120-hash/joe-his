package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity @Table(name = "ot_consents")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtConsent extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 30)
    private String consentType; // SURGICAL, ANESTHESIA, BLOOD, IMPLANT, PROCEDURE

    @Column(length = 100)
    private String signedBy;

    @Column(length = 50)
    private String relationship;

    @Column(length = 100)
    private String witness;

    private LocalDate consentDate;

    @Column(length = 100)
    private String verifiedBy;

    @Column(columnDefinition = "TEXT")
    private String remarks;

    // Extended fields
    @Column(length = 100)
    private String consentObtainedBy;

    @Column(length = 100)
    private String patientName;

    @Column(length = 100)
    private String guardianName;

    @Column(length = 200)
    private String consentFor;

    @Column(length = 30)
    private String languageUsed;

    @Column(length = 100)
    private String witnessName;

    private Boolean risksExplained;
    private Boolean benefitsExplained;
    private Boolean alternativesExplained;
    private Boolean patientUnderstood;
    private Boolean patientSigned;
    private Boolean guardianSigned;
    private Boolean witnessSigned;
    private Boolean interpreterRequired;
}
