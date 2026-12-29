package com.joe.his.entity.icu;

import jakarta.persistence.*;
import lombok.*;

/** Severity score. The inputs are kept so the total can be explained later. */
@Entity
@Table(name = "icu_scores")
@Getter @Setter @NoArgsConstructor
public class IcuScore extends IcuEntry {

    @Column(nullable = false, length = 20)
    private String type;  // GCS, SOFA, APACHE_II

    @Column(columnDefinition = "TEXT")
    private String inputs;  // JSON

    @Column(nullable = false)
    private Integer total;

    @Column(length = 255)
    private String interpretation;
}
