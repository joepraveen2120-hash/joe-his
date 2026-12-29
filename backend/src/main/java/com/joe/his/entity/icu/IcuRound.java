package com.joe.his.entity.icu;

import com.joe.his.entity.master.Doctor;
import jakarta.persistence.*;
import lombok.*;

/** Intensivist round, system by system. */
@Entity
@Table(name = "icu_rounds")
@Getter @Setter @NoArgsConstructor
public class IcuRound extends IcuEntry {

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id")
    private Doctor doctor;

    @Column(columnDefinition = "TEXT")
    private String events;  // last 24 hours

    @Column(columnDefinition = "TEXT")
    private String neuro;

    @Column(columnDefinition = "TEXT")
    private String cardiovascular;

    @Column(columnDefinition = "TEXT")
    private String respiratory;

    @Column(columnDefinition = "TEXT")
    private String renal;

    @Column(columnDefinition = "TEXT")
    private String gastrointestinal;

    @Column(columnDefinition = "TEXT")
    private String haematology;

    @Column(columnDefinition = "TEXT")
    private String infection;

    @Column(columnDefinition = "TEXT")
    private String plan;

    @Column(columnDefinition = "TEXT")
    private String goals;
}
