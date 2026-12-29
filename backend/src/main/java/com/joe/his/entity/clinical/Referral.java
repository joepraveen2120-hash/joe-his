package com.joe.his.entity.clinical;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** One specialty asking another for an opinion. */
@Entity
@Table(name = "referrals")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Referral extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String referralNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id")
    private Admission admission;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "appointment_id")
    private Appointment appointment;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "from_department_id")
    private Department fromDepartment;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "from_doctor_id")
    private Doctor fromDoctor;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "to_department_id", nullable = false)
    private Department toDepartment;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "to_doctor_id")
    private Doctor toDoctor;

    @Column(length = 20)
    @Builder.Default
    private String priority = "ROUTINE";  // ROUTINE, URGENT, EMERGENCY

    @Column(nullable = false, columnDefinition = "TEXT")
    private String reason;

    @Column(columnDefinition = "TEXT")
    private String clinicalSummary;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "REQUESTED";  // REQUESTED, ACCEPTED, RESPONDED, DECLINED, CANCELLED

    @Column(length = 100)
    private String requestedBy;

    private LocalDateTime requestedAt;

    @Column(length = 100)
    private String acceptedBy;

    private LocalDateTime acceptedAt;

    @Column(columnDefinition = "TEXT")
    private String findings;

    @Column(columnDefinition = "TEXT")
    private String opinion;

    @Column(columnDefinition = "TEXT")
    private String recommendations;

    private Boolean reviewNeeded;

    @Column(length = 100)
    private String respondedBy;

    private LocalDateTime respondedAt;

    @Column(length = 255)
    private String declineReason;
}
