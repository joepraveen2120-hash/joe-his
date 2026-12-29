package com.joe.his.entity.common;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Who did what, and when, on a workflow record. Shown as the timeline in Billing, Insurance, ICU, Discharge and MRD. */
@Entity
@Table(name = "activity_logs", indexes = @Index(name = "idx_activity_record", columnList = "module, recordId"))
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ActivityLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 30)
    private String module;      // BILLING, INSURANCE, ICU, DISCHARGE, MRD, FOLLOWUP, REFERRAL

    @Column(nullable = false)
    private Long recordId;

    @Column(nullable = false, length = 150)
    private String action;

    @Column(columnDefinition = "TEXT")
    private String details;

    @Column(length = 100)
    private String performedBy;

    @Column(nullable = false)
    private LocalDateTime performedAt;
}
