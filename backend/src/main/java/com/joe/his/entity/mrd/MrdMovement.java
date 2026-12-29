package com.joe.his.entity.mrd;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** The file leaving the record room and coming back. */
@Entity
@Table(name = "mrd_movements")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class MrdMovement extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "file_id", nullable = false)
    @JsonIgnore
    private MedicalRecordFile file;

    @Column(nullable = false, length = 100)
    private String issuedTo;

    @Column(length = 100)
    private String department;

    @Column(length = 200)
    private String purpose;

    @Column(length = 100)
    private String issuedBy;

    @Column(nullable = false)
    private LocalDateTime issuedAt;

    private LocalDate dueBack;

    @Column(length = 100)
    private String returnedBy;

    private LocalDateTime returnedAt;

    @Column(length = 100)
    private String conditionOnReturn;
}
