package com.joe.his.entity.ipd;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "ipd_encounters")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class IpdEncounter extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 25)
    private String encounterNumber;

    @OneToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false, unique = true)
    private Admission admission;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    // The OPD appointment that triggered this admission (may be null for emergency direct admits)
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "source_appointment_id")
    private Appointment sourceAppointment;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admitting_doctor_id")
    private Doctor admittingDoctor;

    @Column(nullable = false)
    private LocalDateTime admittedAt;

    private LocalDateTime dischargedAt;

    // Clinical context carried from OPD
    @Column(columnDefinition = "TEXT")
    private String admissionDiagnosis;

    @Column(columnDefinition = "TEXT")
    private String clinicalSummaryFromOpd;

    @Column(length = 20)
    private String icd10Code;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private Status status = Status.ACTIVE;

    public enum Status {
        ACTIVE,       // Patient currently admitted
        DISCHARGED,   // Normal discharge
        TRANSFERRED,  // Transferred to another facility
        ABSCONDED,    // Left against medical advice
        EXPIRED
    }
}
