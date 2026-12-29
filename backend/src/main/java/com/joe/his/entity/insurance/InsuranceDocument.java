package com.joe.his.entity.insurance;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Paper the insurer needs with the pre-auth or the claim. */
@Entity
@Table(name = "insurance_documents")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class InsuranceDocument extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "insurance_case_id", nullable = false)
    @JsonIgnore
    private InsuranceCase insuranceCase;

    @Column(nullable = false, length = 100)
    private String name;

    @Column(length = 20)
    private String stage;  // PREAUTH, CLAIM

    @Builder.Default
    private Boolean mandatory = true;

    @Builder.Default
    private Boolean received = false;

    @Column(length = 100)
    private String receivedBy;

    private LocalDateTime receivedAt;

    @Column(length = 255)
    private String remarks;
}
