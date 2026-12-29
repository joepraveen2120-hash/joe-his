package com.joe.his.entity.icu;

import jakarta.persistence.*;
import lombok.*;

/** Daily infection-prevention and care checklist. */
@Entity
@Table(name = "icu_bundles")
@Getter @Setter @NoArgsConstructor
public class IcuBundle extends IcuEntry {

    @Column(length = 20)
    private String shift;

    @Column(columnDefinition = "TEXT")
    private String items;  // JSON: item key -> true, false or null when not applicable

    private Integer compliance;  // percent of applicable items done

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
