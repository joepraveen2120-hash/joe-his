package com.joe.his.entity.ipd;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.master.Doctor;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "doctor_rounds")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class DoctorRound extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDateTime roundAt;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id")
    private Doctor doctor;

    @Column(length = 50)
    private String roundType;

    @Column(columnDefinition = "TEXT")
    private String chiefComplaint;

    @Column(columnDefinition = "TEXT")
    private String clinicalFindings;

    @Column(columnDefinition = "TEXT")
    private String assessment;

    @Column(columnDefinition = "TEXT")
    private String plan;

    @Column(columnDefinition = "TEXT")
    private String medicationChanges;

    @Column(columnDefinition = "TEXT")
    private String newOrders;

    @Column(columnDefinition = "TEXT")
    private String dischargePlan;

    @Column(columnDefinition = "TEXT")
    private String transferPlan;
}
