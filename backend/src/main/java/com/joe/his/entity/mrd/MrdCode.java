package com.joe.his.entity.mrd;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

/** A diagnosis or procedure code given to the file. */
@Entity
@Table(name = "mrd_codes")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class MrdCode extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "file_id", nullable = false)
    @JsonIgnore
    private MedicalRecordFile file;

    @Column(nullable = false, length = 20)
    private String kind;  // PRIMARY, SECONDARY, COMPLICATION, PROCEDURE, CAUSE_OF_DEATH

    @Column(nullable = false, length = 20)
    private String code;

    @Column(length = 255)
    private String description;
}
