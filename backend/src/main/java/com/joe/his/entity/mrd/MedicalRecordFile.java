package com.joe.his.entity.mrd;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** The paper file of one discharged admission. */
@Entity
@Table(name = "mrd_files")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class MedicalRecordFile extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String fileNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "AWAITED";  // AWAITED, RECEIVED, CODED, AUDITED, ARCHIVED

    @Builder.Default
    private Boolean medicoLegal = false;

    @Column(length = 100)
    private String receivedBy;

    private LocalDateTime receivedAt;

    @Column(length = 100)
    private String handedOverBy;

    private Integer pageCount;

    @Column(length = 100)
    private String codedBy;

    private LocalDateTime codedAt;

    private Integer auditScore;

    @Column(columnDefinition = "TEXT")
    private String auditRemarks;

    @Column(length = 100)
    private String auditedBy;

    private LocalDateTime auditedAt;

    @Column(length = 30)
    private String rack;

    @Column(length = 30)
    private String shelf;

    @Column(length = 30)
    private String box;

    @Builder.Default
    private Boolean scanned = false;

    @Column(length = 100)
    private String archivedBy;

    private LocalDateTime archivedAt;

    private Integer retentionYears;

    private LocalDate retainUntil;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
