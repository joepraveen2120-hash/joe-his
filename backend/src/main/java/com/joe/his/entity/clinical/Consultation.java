package com.joe.his.entity.clinical;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.appointment.Appointment;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "consultations")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Consultation extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id", nullable = true)
    private Doctor doctor;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "appointment_id")
    private Appointment appointment;

    private LocalDateTime consultedAt;

    // SOAP Notes
    @Column(columnDefinition = "TEXT")
    private String subjective;

    @Column(columnDefinition = "TEXT")
    private String objective;

    @Column(columnDefinition = "TEXT")
    private String assessment;

    @Column(columnDefinition = "TEXT")
    private String plan;

    // History
    @Column(columnDefinition = "TEXT")
    private String pastMedicalHistory;

    @Column(columnDefinition = "TEXT")
    private String familyHistory;

    @Column(columnDefinition = "TEXT")
    private String surgicalHistory;

    // Diagnosis
    @Column(length = 20)
    private String icd10Code;

    @Column(length = 255)
    private String diagnosisDescription;

    @Column(columnDefinition = "TEXT")
    private String treatmentPlan;

    @Column(columnDefinition = "TEXT")
    private String prescription;

    @Column(length = 255)
    private String advice;

    private LocalDate followUpDate;

    @Enumerated(EnumType.STRING)
    private Status status = Status.DRAFT;

    // Set to ADMITTED_TO_IPD when patient is confirmed admitted; makes OPD chart read-only
    @Column(length = 30)
    private String outcome;

    // Written back from IpdEncounter for quick cross-reference in OPD chart
    @Column(length = 25)
    private String ipdEncounterNumber;

    public enum Status { DRAFT, COMPLETED }
}

