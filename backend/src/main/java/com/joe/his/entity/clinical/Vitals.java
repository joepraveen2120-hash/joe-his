package com.joe.his.entity.clinical;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.appointment.Appointment;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "vitals")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Vitals extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "appointment_id")
    private Appointment appointment;

    private LocalDateTime recordedAt;

    private BigDecimal height;
    private BigDecimal weight;
    private BigDecimal bmi;
    private BigDecimal temperature;
    private Integer pulseRate;
    private Integer respirationRate;
    private String bloodPressure;
    private Integer spo2;
    private Integer painScore;
    private BigDecimal bloodSugar;

    @Column(length = 500)
    private String chiefComplaint;

    @Column(length = 500)
    private String allergies;

    @Column(length = 255)
    private String riskAssessment;

    // Extended clinical history for AI-assisted diagnosis
    @Column(length = 200)
    private String symptomDuration;       // e.g. "3 days", "2 weeks"

    @Column(length = 50)
    private String symptomOnset;          // SUDDEN / GRADUAL / INTERMITTENT

    @Column(length = 1000)
    private String associatedSymptoms;    // free text: fever, cough, nausea...

    @Column(length = 1000)
    private String pastMedicalHistory;    // diabetes, hypertension, asthma...

    @Column(length = 500)
    private String currentMedications;   // ongoing drugs

    @Column(length = 100)
    private String smokingStatus;         // Never / Ex-smoker / Current

    @Column(length = 100)
    private String alcoholUse;            // None / Occasional / Regular

    @Column(length = 500)
    private String familyHistory;         // relevant family conditions
}

