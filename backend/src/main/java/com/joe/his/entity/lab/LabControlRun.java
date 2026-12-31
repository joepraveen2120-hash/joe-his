package com.joe.his.entity.lab;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** One measured value of a control and what the rules say about it. It is never changed or deleted: an error is explained in the action. */
@Entity
@Table(name = "lab_control_runs", indexes = @Index(name = "idx_control_run", columnList = "control_id, measuredAt"))
@Getter @Setter @NoArgsConstructor
public class LabControlRun extends BaseEntity {

    public enum Outcome { ACCEPTED, WARNING, REJECTED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "control_id")
    private LabControl control;

    @Column(nullable = false)
    private LocalDateTime measuredAt;

    @Column(name = "measured_value", nullable = false)
    private Double value;

    /** How many SD from the target, with the target of that day. */
    @Column(nullable = false)
    private Double z;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Outcome outcome;

    /** The rule that was broken, like 1-3s. */
    @Column(name = "broken_rule", length = 10)
    private String rule;

    @Column(length = 100)
    private String measuredBy;

    @Column(length = 300)
    private String comment;

    /** What was done after a rejected value. The control is measured again afterwards. */
    @Column(columnDefinition = "TEXT")
    private String action;

    @Column(length = 100)
    private String actionBy;

    private LocalDateTime actionAt;
}
