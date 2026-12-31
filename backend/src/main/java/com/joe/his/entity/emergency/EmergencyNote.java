package com.joe.his.entity.emergency;

import jakarta.persistence.*;
import lombok.*;

/** What a doctor or a nurse writes down during the visit. */
@Entity
@Table(name = "emergency_notes")
@Getter @Setter @NoArgsConstructor
public class EmergencyNote extends EmergencyEntry {

    /** PROGRESS, NURSING, SPECIALIST, FAMILY or HANDOVER */
    @Column(nullable = false, length = 12)
    private String kind = "PROGRESS";

    @Column(nullable = false, columnDefinition = "TEXT")
    private String text;
}
