package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name = "ot_return_transfers")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtReturnTransfer extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 30)
    private String destination; // WARD, ICU, NICU, PICU, STEP_DOWN_UNIT, HDU

    @Column(length = 100)
    private String destinationDetail; // Ward name / bed number

    private LocalDateTime transferTime;

    @Column(length = 100)
    private String receivedBy;

    @Column(length = 100)
    private String transferredBy;

    @Column(length = 50)
    private String patientCondition;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
