package com.joe.his.entity.lab;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

/** How long an order may take until its result is released, by its priority, and how soon a critical result is told. There is one row. */
@Entity
@Table(name = "lab_limits")
@Getter @Setter @NoArgsConstructor
public class LabLimits extends BaseEntity {

    public static final Long ONLY = 1L;

    @Id
    private Long id = ONLY;

    @Column(nullable = false)
    private Integer statMinutes = 60;

    @Column(nullable = false)
    private Integer urgentMinutes = 4 * 60;

    @Column(nullable = false)
    private Integer routineMinutes = 24 * 60;

    @Column(nullable = false)
    private Integer callMinutes = 30;

    /** The limit of an order that has no own one. */
    public int of(String priority) { return "STAT".equals(priority) ? statMinutes : "URGENT".equals(priority) ? urgentMinutes : routineMinutes; }
}
