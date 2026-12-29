package com.joe.his.entity.icu;

import jakarta.persistence.*;
import lombok.*;

/** A ventilator or oxygen setting. The latest row is the current support. */
@Entity
@Table(name = "icu_ventilation")
@Getter @Setter @NoArgsConstructor
public class IcuVentilation extends IcuEntry {

    @Column(nullable = false, length = 20)
    private String event;  // START, CHANGE, STOP

    @Column(nullable = false, length = 20)
    private String support;  // INVASIVE, NIV, HFNC, OXYGEN, ROOM_AIR

    @Column(length = 30)
    private String mode;  // VC-AC, PC-AC, SIMV, PSV, CPAP, BiPAP

    private Integer fio2;

    private Integer peep;

    private Integer tidalVolume;

    private Integer rateSet;

    private Integer pressureSupport;

    private Integer plateauPressure;

    @Column(length = 100)
    private String airway;  // e.g. ETT 7.5 at 22 cm

    @Column(length = 30)
    private String weaningTrial;  // SBT_PASSED, SBT_FAILED, NOT_DONE

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
