package com.joe.his.entity.radiology;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "radiology_procedure_master")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class RadiologyProcedure extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String procedureCode;

    @Column(nullable = false, length = 150)
    private String procedureName;

    @Column(nullable = false, length = 50)
    private String modality;        // X-Ray, CT Scan, MRI, Ultrasound, etc.

    @Column(length = 100)
    private String bodyPart;

    @Column(length = 50)
    private String category;        // Diagnostic, Interventional, Screening, etc.

    @Column(length = 50)
    private String department;      // Radiology, Cardiology, etc.

    @Column(length = 20)
    private String laterality;      // BILATERAL, LEFT, RIGHT, NA

    @Column
    private Integer viewCount;      // number of views/images required

    @Column(nullable = false)
    private Boolean contrastRequired = false;

    @Column(length = 300)
    private String preparationRequired; // fasting, bowel prep, etc. (null = none)

    @Column(nullable = false)
    private Boolean radiologistRequired = true;

    @Column(nullable = false)
    private Boolean technologistRequired = true;

    @Column
    private Integer durationMinutes;

    @Column(precision = 10)
    private java.math.BigDecimal chargeAmount;

    @Column(length = 10)
    private String cptCode;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Status status = Status.ACTIVE;

    public enum Status { ACTIVE, INACTIVE }
}
