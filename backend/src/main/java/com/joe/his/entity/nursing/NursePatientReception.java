package com.joe.his.entity.nursing;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "nurse_patient_reception")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class NursePatientReception extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDateTime receivedDateTime;

    @Column(length = 100)
    private String receivedBy;

    @Column(length = 100)
    private String sourceLocation;

    @Column(length = 50)
    private String patientConditionOnArrival;

    private Boolean belongingsReceived;

    @Column(length = 100)
    private String attenderName;

    @Column(length = 50)
    private String attenderRelation;

    @Column(length = 15)
    private String attenderPhone;

    @Column(columnDefinition = "TEXT")
    private String handoverNotes;

    @Column(length = 20)
    private String status = "COMPLETED";
}
