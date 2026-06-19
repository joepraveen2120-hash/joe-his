package com.joe.his.entity.lab;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "lab_orders")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class LabOrder extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String orderNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id", nullable = false)
    private Doctor doctor;

    @Column(length = 100)
    private String testCategory;

    @Column(nullable = false, length = 100)
    private String testName;

    @Column(length = 10)
    private String priority = "ROUTINE";

    @Column(length = 500)
    private String clinicalNotes;

    // Sample collection
    @Column(length = 50)
    private String sampleType;

    private LocalDateTime collectionDate;

    @Column(length = 100)
    private String collectedBy;

    @Column(length = 50)
    private String barcode;

    // Result
    @Column(columnDefinition = "TEXT")
    private String result;

    @Column(length = 50)
    private String unit;

    @Column(length = 100)
    private String referenceRange;

    @Column(length = 500)
    private String remarks;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.ORDERED;

    public enum Status { ORDERED, SAMPLE_COLLECTED, PROCESSING, RESULTED, APPROVED, DELIVERED }
}

