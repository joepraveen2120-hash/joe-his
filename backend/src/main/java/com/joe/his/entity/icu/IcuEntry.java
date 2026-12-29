package com.joe.his.entity.icu;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Common part of every ICU chart row: which stay, when and by whom. */
@MappedSuperclass
@Getter @Setter
public abstract class IcuEntry extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "stay_id", nullable = false)
    @JsonIgnore
    private IcuStay stay;

    @Column(nullable = false)
    private LocalDateTime recordedAt;

    @Column(length = 100)
    private String recordedBy;
}
