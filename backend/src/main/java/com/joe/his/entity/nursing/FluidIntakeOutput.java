package com.joe.his.entity.nursing;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "fluid_intake_output")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class FluidIntakeOutput extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDateTime recordedDateTime;

    // INTAKE or OUTPUT
    @Column(length = 10)
    private String ioType;

    // e.g. "Oral Fluids", "IV Fluids", "Urine", "Drain Output"
    @Column(length = 100)
    private String category;

    private Double volume;

    @Column(length = 10)
    private String unit = "mL";

    // route for intake / source for output
    @Column(length = 100)
    private String routeOrSource;

    @Column(length = 100)
    private String recordedBy;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
