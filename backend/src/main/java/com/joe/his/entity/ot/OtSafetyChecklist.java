package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name = "ot_safety_checklists")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtSafetyChecklist extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    // Sign-In (before induction)
    private Boolean correctPatient;
    private Boolean correctProcedure;
    private Boolean correctSite;
    private Boolean consentConfirmed;
    private Boolean allergyReviewed;
    private Boolean airwayRiskAssessed;
    private Boolean bloodLossRiskAssessed;

    // Time-Out (before incision)
    private Boolean teamIntroduced;
    private Boolean antibioticsGiven;
    private Boolean imagingAvailable;
    private Boolean equipmentReady;
    private Boolean bloodAvailable;
    private Boolean anesthesiaMachineChecked;
    private Boolean pulseOximeterFunctioning;
    private Boolean timeOutCompleted;

    // Sign-Out (before patient leaves OT)
    private Boolean procedureNameConfirmed;
    private Boolean instrumentCountCorrect;
    private Boolean specimenLabelled;
    private Boolean equipmentProblemsAddressed;
    private Boolean recoveryPlanConfirmed;

    @Column(length = 100)
    private String briefingBy;

    private LocalDateTime checklistTime;

    @Column(columnDefinition = "TEXT")
    private String remarks;

    // WHO Sign-In fields
    private java.time.LocalDate checklistDate;

    @Column(length = 100)
    private String conductedBy;

    private Boolean signInPatientIdentityConfirmed;
    private Boolean signInSiteMarked;
    private Boolean signInConsentConfirmed;
    private Boolean signInAnesthesiaMachineChecked;
    private Boolean signInPulseOximeter;
    private Boolean signInKnownAllergy;
    private Boolean signInDifficultAirway;
    private Boolean signInRiskOfBloodLoss;

    // WHO Time-Out fields
    private Boolean timeOutTeamIntroduced;
    private Boolean timeOutPatientNameConfirmed;
    private Boolean timeOutSiteConfirmed;
    private Boolean timeOutProcedureConfirmed;
    private Boolean timeOutAntibioticGiven;
    private Boolean timeOutEssentialImagingDisplayed;
    private Boolean timeOutSpecialConcerns;

    // WHO Sign-Out fields
    private Boolean signOutProcedureRecorded;
    private Boolean signOutSpecimenLabeled;
    private Boolean signOutEquipmentCounted;
    private Boolean signOutPatientRecoveryAddressed;
}
