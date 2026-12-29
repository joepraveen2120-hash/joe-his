package com.joe.his.entity.radiology;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "dicom_conflicts")
@Getter @Setter @NoArgsConstructor
public class DicomConflict extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 100)
    private String studyInstanceUid;

    @Column(length = 500)
    private String studyPath;

    @Column(length = 50)
    private String accessionNumber;

    @Column(length = 100)
    private String dicomPatientId;

    @Column(length = 200)
    private String dicomPatientName;

    @Column(length = 20)
    private String modality;

    private Integer imageCount;

    // NO_MATCH  — no RadiologyOrder is waiting for this study
    // PATIENT_MISMATCH — patient number, AccessionNumber or study matched but patient details differ
    // SEVERAL_ORDERS — more than one order fits
    @Column(length = 20)
    private String conflictReason;

    @Column(columnDefinition = "TEXT")
    private String conflictDetail;

    private LocalDateTime arrivedAt;

    // PENDING | RESOLVED | DISMISSED
    @Column(length = 20)
    private String status = "PENDING";

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "linked_order_id")
    private RadiologyOrder linkedOrder;

    @Column(length = 100)
    private String resolvedBy;

    private LocalDateTime resolvedAt;
}
