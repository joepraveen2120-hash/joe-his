package com.joe.his.entity.nursing;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "nursing_procedures")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class NursingProcedure extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 200)
    private String procedureName;

    private LocalDateTime procedureDateTime;

    @Column(length = 100)
    private String performedBy;

    @Column(length = 20)
    private String procedureStatus = "COMPLETED";

    @Column(columnDefinition = "TEXT")
    private String observations;

    @Column(columnDefinition = "TEXT")
    private String complications;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
