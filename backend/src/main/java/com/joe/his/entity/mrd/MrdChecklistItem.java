package com.joe.his.entity.mrd;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** A document the file must contain. */
@Entity
@Table(name = "mrd_checklist_items")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class MrdChecklistItem extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "file_id", nullable = false)
    @JsonIgnore
    private MedicalRecordFile file;

    @Column(nullable = false, length = 100)
    private String document;

    @Column(length = 50)
    private String category;

    @Builder.Default
    private Boolean mandatory = true;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "MISSING";  // PRESENT, MISSING, NOT_APPLICABLE

    @Column(length = 20)
    private String source;  // SYSTEM (found in the software) or MANUAL

    @Column(length = 100)
    private String responsible;  // who must complete it

    @Column(length = 255)
    private String remarks;

    @Column(length = 100)
    private String updatedBy;

    private LocalDateTime updatedAt;
}
