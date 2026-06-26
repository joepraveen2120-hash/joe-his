package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name = "ot_operative_notes")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtOperativeNote extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(columnDefinition = "TEXT")
    private String operationNote;

    @Column(columnDefinition = "TEXT")
    private String findings;

    @Column(columnDefinition = "TEXT")
    private String procedurePerformed;

    @Column(columnDefinition = "TEXT")
    private String complications;

    private Integer bloodLossMl;

    @Column(columnDefinition = "TEXT")
    private String specimenDetails;

    @Column(columnDefinition = "TEXT")
    private String postOpOrders;

    @Column(length = 100)
    private String completedBy;

    private LocalDateTime completedAt;
}
