package com.joe.his.entity.discharge;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** One department confirming nothing is pending on its side. */
@Entity
@Table(name = "discharge_clearances")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class DischargeClearance extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "discharge_case_id", nullable = false)
    @JsonIgnore
    private DischargeCase dischargeCase;

    @Column(nullable = false, length = 30)
    private String department;  // NURSING, PHARMACY, LAB, RADIOLOGY, OT, DIETARY, INSURANCE, BILLING

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "PENDING";  // PENDING, CLEARED, OVERRIDDEN

    @Column(columnDefinition = "TEXT")
    private String remarks;

    @Column(length = 100)
    private String clearedBy;

    private LocalDateTime clearedAt;
}
