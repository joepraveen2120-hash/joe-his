package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity @Table(name = "ot_surgery_requests")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtSurgeryRequest extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(unique = true, length = 30)
    private String requestNumber;

    @Column(length = 150)
    private String proposedProcedure;

    @Column(length = 100)
    private String surgeryType;

    @Column(length = 100)
    private String requestingDoctor;

    @Column(length = 100)
    private String surgeonName;

    @Column(length = 100)
    private String anesthesiologistName;

    @Column(length = 20)
    private String priority; // EMERGENCY, URGENT, ELECTIVE

    private LocalDate requestDate;

    @Column(columnDefinition = "TEXT")
    private String specialRequirements;

    @Column(length = 30)
    private String status; // PENDING, SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
