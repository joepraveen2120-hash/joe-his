package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity @Table(name = "ot_schedules")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtSchedule extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 100)
    private String otCoordinator;

    private LocalDate requestedDate;
    private LocalDate scheduledDate;

    @Column(length = 50)
    private String otRoom;

    @Column(length = 30)
    private String scheduledTime;

    @Column(length = 100)
    private String surgeonName;

    @Column(length = 100)
    private String anesthesiologistName;

    @Column(length = 100)
    private String scrubNurse;

    @Column(length = 100)
    private String circulatingNurse;

    @Column(length = 50)
    private String otType;

    private Integer estimatedDurationMinutes;

    @Column(length = 20)
    private String priority;

    @Column(length = 30)
    private String status; // SCHEDULED, CONFIRMED, POSTPONED, CANCELLED

    private Boolean otAvailabilityConfirmed;
    private Boolean surgeonAvailabilityConfirmed;
    private Boolean anesthetistAvailabilityConfirmed;
    private Boolean equipmentAvailabilityConfirmed;
    private Boolean implantAvailabilityConfirmed;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
