package com.joe.his.entity.clinical;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;

/** Problem list: long-term conditions every specialty should know about. */
@Entity
@Table(name = "patient_problems")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class PatientProblem extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @Column(nullable = false, length = 200)
    private String problem;

    @Column(length = 20)
    private String icd10Code;

    @Column(length = 100)
    private String specialty;

    private LocalDate onsetDate;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "ACTIVE";  // ACTIVE, RESOLVED

    private LocalDate resolvedDate;

    @Column(length = 100)
    private String recordedBy;

    @Column(columnDefinition = "TEXT")
    private String notes;
}
