package com.joe.his.entity.nursing;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "shift_handovers")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ShiftHandover extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 100)
    private String outgoingNurse;

    @Column(length = 100)
    private String incomingNurse;

    private LocalDate shiftDate;

    // MORNING / AFTERNOON / EVENING / NIGHT
    @Column(length = 20)
    private String shiftTime;

    private LocalDateTime handoverDateTime;

    @Column(length = 100)
    private String patientCondition;

    @Column(columnDefinition = "TEXT")
    private String pendingTasks;

    @Column(columnDefinition = "TEXT")
    private String pendingMedications;

    @Column(columnDefinition = "TEXT")
    private String pendingInvestigations;

    @Column(columnDefinition = "TEXT")
    private String specialInstructions;

    @Column(columnDefinition = "TEXT")
    private String handoverNotes;
}
