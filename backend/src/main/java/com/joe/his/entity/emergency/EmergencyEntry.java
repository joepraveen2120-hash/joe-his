package com.joe.his.entity.emergency;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Common part of everything that is written down during a visit: which visit, when and by whom. */
@MappedSuperclass
@Getter @Setter
public abstract class EmergencyEntry extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "visit_id", nullable = false)
    @JsonIgnore
    private EmergencyVisit visit;

    @Column(nullable = false)
    private LocalDateTime recordedAt;

    @Column(length = 100)
    private String recordedBy;
}
