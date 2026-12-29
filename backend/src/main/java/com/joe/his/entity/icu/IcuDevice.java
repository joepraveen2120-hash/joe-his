package com.joe.his.entity.icu;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Line, tube or catheter. Device days count from insertion to removal. */
@Entity
@Table(name = "icu_devices")
@Getter @Setter @NoArgsConstructor
public class IcuDevice extends IcuEntry {

    @Column(nullable = false, length = 40)
    private String type;  // CENTRAL_LINE, ARTERIAL_LINE, ENDOTRACHEAL_TUBE, TRACHEOSTOMY, URINARY_CATHETER, NG_TUBE, CHEST_DRAIN, DIALYSIS_CATHETER

    @Column(length = 100)
    private String site;

    @Column(length = 50)
    private String size;

    @Column(nullable = false)
    private LocalDateTime insertedAt;

    @Column(length = 100)
    private String insertedBy;

    private LocalDateTime removedAt;

    @Column(length = 100)
    private String removedBy;

    @Column(length = 200)
    private String removalReason;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
