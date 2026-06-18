package com.joe.his.entity.master;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalTime;

@Entity
@Table(name = "doctor_schedules")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class DoctorSchedule extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id", nullable = false)
    private Doctor doctor;

    // MON, TUE, WED, THU, FRI, SAT, SUN
    @Column(nullable = false, length = 3)
    private String dayOfWeek;

    @Column(nullable = false)
    private LocalTime startTime;

    @Column(nullable = false)
    private LocalTime endTime;

    // slot duration in minutes e.g. 15, 20, 30
    @Column(nullable = false)
    private Integer slotDurationMinutes = 15;

    // max patients per slot
    @Column(nullable = false)
    private Integer maxPatients = 1;

    @Column(nullable = false)
    private String status = "ACTIVE";
}
