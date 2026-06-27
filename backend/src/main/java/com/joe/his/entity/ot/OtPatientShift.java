package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name = "ot_patient_shifts")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtPatientShift extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDateTime shiftTime;

    @Column(length = 100)
    private String transportStaff;

    @Column(length = 100)
    private String fromWard;

    @Column(length = 50)
    private String toOtRoom;

    @Column(length = 50)
    private String patientCondition;

    @Column(length = 50)
    private String transportMethod; // WHEELCHAIR, STRETCHER, BED

    @Column(columnDefinition = "TEXT")
    private String remarks;

    // Extended fields
    private LocalDateTime shiftDateTime;

    @Column(length = 100)
    private String shiftedFrom;

    @Column(length = 100)
    private String shiftedBy;

    @Column(length = 100)
    private String escortedBy;

    @Column(length = 50)
    private String transportMode;

    @Column(length = 100)
    private String receivedBy;

    private Boolean oxygenAdministered;
    private Boolean ivRunning;
    private Boolean monitorAttached;
    private Boolean handoverGiven;
}
