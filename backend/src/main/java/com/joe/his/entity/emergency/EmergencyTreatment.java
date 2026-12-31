package com.joe.his.entity.emergency;

import com.joe.his.entity.master.Service;
import com.joe.his.entity.pharmacy.Medicine;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** A medicine, a drip or a procedure that a doctor asked for and a nurse or doctor carried out. recordedAt is when it was asked for. */
@Entity
@Table(name = "emergency_treatments")
@Getter @Setter @NoArgsConstructor
public class EmergencyTreatment extends EmergencyEntry {

    /** MEDICINE, FLUID or PROCEDURE */
    @Column(nullable = false, length = 12)
    private String kind;

    @Column(nullable = false, length = 150)
    private String name;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "medicine_id")
    private Medicine medicine;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "service_id")
    private Service service;

    @Column(length = 60)
    private String dose;

    @Column(length = 40)
    private String route;

    /** Tablets, ampoules or bottles, for the bill */
    private Integer quantity;

    @Column(length = 500)
    private String instructions;

    /** ORDERED, DONE or CANCELLED */
    @Column(nullable = false, length = 12)
    private String status = "ORDERED";

    private LocalDateTime doneAt;

    @Column(length = 100)
    private String doneBy;

    /** The effect, or why it was cancelled */
    @Column(length = 500)
    private String result;
}
