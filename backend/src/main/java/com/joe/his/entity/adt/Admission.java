package com.joe.his.entity.adt;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.master.Ward;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "admissions")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Admission extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String admissionNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @Column(nullable = false)
    private LocalDateTime admissionDate;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "department_id")
    private Department department;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id", nullable = false)
    private Doctor doctor;

    @Column(length = 500)
    private String admissionReason;

    @Column(length = 50)
    private String payer;

    @Column(length = 50)
    private String admissionType;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "ward_id")
    private Ward ward;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "bed_id")
    private Bed bed;

    // Discharge
    private LocalDateTime dischargeDate;

    @Column(length = 50)
    private String dischargeType;

    @Column(columnDefinition = "TEXT")
    private String dischargeSummary;

    @Column(columnDefinition = "TEXT")
    private String finalDiagnosis;

    /** Where the patient has to go, when the request says so: ICU, WARD or OBSERVATION. */
    @Column(length = 20)
    private String placeWanted;

    // Appointment that triggered this admission request (optional)
    @Column(name = "appointment_id")
    private Long appointmentId;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.ADMITTED;

    public enum Status { PENDING, ADMITTED, DISCHARGED, TRANSFERRED, ABSCONDED }

    /** Still in a bed. TRANSFERRED counts: older ward transfers were saved with that status. */
    @JsonIgnore
    public boolean isInHouse() {
        return status == Status.ADMITTED || status == Status.TRANSFERRED;
    }
}

