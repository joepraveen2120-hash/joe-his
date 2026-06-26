package com.joe.his.entity.appointment;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalTime;

@Entity
@Table(name = "appointments")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Appointment extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String appointmentNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id", nullable = false)
    private Doctor doctor;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "department_id")
    private Department department;

    @Column(nullable = false)
    private LocalDate appointmentDate;

    @Column(nullable = false)
    private LocalTime appointmentTime;

    @Column(length = 30)
    private String visitType;

    @Column(length = 255)
    private String reasonForVisit;

    @Column(length = 10)
    private String priority = "NORMAL";

    @Column(length = 255)
    private String remarks;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.BOOKED;

    // Check-in fields
    private java.time.LocalTime arrivalTime;
    private String tokenNumber;

    // Set when consultation ends — drives OPD read-only state
    @Enumerated(EnumType.STRING)
    @Column(length = 30)
    private Outcome outcome;

    // IP Encounter number written back here for quick reference
    @Column(length = 25)
    private String ipdEncounterNumber;

    public enum Status {
        BOOKED, CHECKED_IN, IN_PROGRESS, COMPLETED, CANCELLED, NO_SHOW
    }

    public enum Outcome {
        FOLLOW_UP,
        REFERRED_EXTERNAL,
        ADMITTED_TO_IPD,
        DISCHARGED_WELL,
        DECEASED
    }
}
