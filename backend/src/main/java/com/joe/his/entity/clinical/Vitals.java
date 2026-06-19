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
}

