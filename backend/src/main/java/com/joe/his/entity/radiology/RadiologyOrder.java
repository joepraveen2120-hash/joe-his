package com.joe.his.entity.radiology;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "radiology_orders")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class RadiologyOrder extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String orderNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "referring_doctor_id", nullable = true)
    private Doctor referringDoctor;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "radiologist_id")
    private Doctor radiologist;

    @Column(length = 50)
    private String modality;

    @Column(nullable = false, length = 100)
    private String procedure;

    @Column(length = 500)
    private String clinicalHistory;

    @Column(length = 10)
    private String priority = "ROUTINE";

    // Scheduling
    private LocalDateTime scheduledAt;

    @Column(length = 100)
    private String technician;

    @Column(length = 50)
    private String room;

    // Report
    @Column(columnDefinition = "TEXT")
    private String findings;

    @Column(columnDefinition = "TEXT")
    private String impression;

    @Column(length = 500)
    private String recommendation;

    // DICOM integration
    @Column(length = 100)
    private String studyInstanceUid;

    @Column(length = 500)
    private String studyPath;

    private Integer imageCount;

    private java.time.LocalDateTime imagesArrivedAt;

    // Verification trail (matches Lab workflow)
    @Column(length = 100)
    private String verifiedBy;

    private LocalDateTime verifiedAt;

    @Column(length = 500)
    private String verificationNotes;

    @Column(length = 100)
    private String approvedBy;

    private LocalDateTime approvedAt;

    // A finding that cannot wait: a doctor has to be told at once, and the record says who was told, by whom and when
    @Column(length = 200)
    private String criticalFinding;

    @Column(length = 100)
    private String criticalToldTo;

    @Column(length = 100)
    private String criticalToldBy;

    private LocalDateTime criticalToldAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.ORDERED;

    public enum Status { ORDERED, SCHEDULED, IN_PROGRESS, REPORTED, VERIFIED, APPROVED, DELIVERED }
}

