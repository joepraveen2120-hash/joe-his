package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name = "ot_patient_preparations")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtPatientPreparation extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private Boolean ivLineInserted;
    private Boolean siteMarked;
    private Boolean skinPrepared;
    private Boolean hairRemoved;
    private Boolean antibioticsGiven;
    private Boolean foleyInserted;
    private Boolean nasogastricInserted;
    private Boolean premedGiven;
    private Boolean jewelryRemoved;
    private Boolean nailPolishRemoved;
    private Boolean identificationBandVerified;

    @Column(columnDefinition = "TEXT")
    private String checklistNotes;

    @Column(length = 100)
    private String completedBy;

    private LocalDateTime completedTime;
}
