package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;

@Entity @Table(name = "ot_implant_consumables")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtImplantConsumable extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 20)
    private String itemType; // IMPLANT, CONSUMABLE

    @Column(length = 200)
    private String itemName;

    @Column(length = 100)
    private String manufacturer;

    @Column(length = 50)
    private String batchNumber;

    @Column(length = 50)
    private String serialNumber;

    private Integer quantity;

    @Column(length = 20)
    private String unit;

    private Double unitCost;
    private Double totalCost;

    @Column(length = 100)
    private String implantSite;

    @Column(length = 100)
    private String implantedBy;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
