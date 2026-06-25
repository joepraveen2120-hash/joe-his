package com.joe.his.entity.nursing;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "patient_identity_verification")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class PatientIdentityVerification extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private Boolean patientNameVerified;
    private Boolean mrnVerified;
    private Boolean wristbandChecked;
    private Boolean allergyAlertChecked;
    private Boolean bedVerified;

    @Column(length = 100)
    private String verifiedBy;

    private LocalDateTime verifiedDateTime;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
