package com.joe.his.entity.clinical;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "patient_allergies")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class PatientAllergy extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @Column(nullable = false, length = 150)
    private String allergen;

    @Column(length = 20)
    private String type;  // DRUG, FOOD, ENVIRONMENT, OTHER

    @Column(length = 255)
    private String reaction;

    @Column(length = 20)
    private String severity;  // MILD, MODERATE, SEVERE

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "ACTIVE";  // ACTIVE, INACTIVE

    @Column(length = 100)
    private String recordedBy;

    @Column(columnDefinition = "TEXT")
    private String notes;
}
