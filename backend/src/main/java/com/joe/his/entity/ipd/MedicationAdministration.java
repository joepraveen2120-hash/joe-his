package com.joe.his.entity.ipd;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "medication_administrations")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class MedicationAdministration extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 200)
    private String medicationName;

    @Column(length = 50)
    private String dose;

    @Column(length = 50)
    private String route;

    private LocalDateTime scheduledTime;
    private LocalDateTime administeredTime;

    @Column(length = 100)
    private String administeredBy;

    @Column(length = 20)
    private String status;

    @Column(columnDefinition = "TEXT")
    private String reasonIfMissed;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
