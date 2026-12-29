package com.joe.his.entity.insurance;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** A question from the insurer that must be answered before it decides. */
@Entity
@Table(name = "insurance_queries")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class InsuranceQuery extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "insurance_case_id", nullable = false)
    @JsonIgnore
    private InsuranceCase insuranceCase;

    @Column(length = 20)
    private String stage;  // PREAUTH, CLAIM

    @Column(nullable = false, columnDefinition = "TEXT")
    private String queryText;

    private LocalDateTime raisedAt;

    private LocalDateTime dueBy;

    @Column(columnDefinition = "TEXT")
    private String response;

    @Column(length = 100)
    private String respondedBy;

    private LocalDateTime respondedAt;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String status = "OPEN";  // OPEN, ANSWERED, CLOSED (decided without an answer)
}
