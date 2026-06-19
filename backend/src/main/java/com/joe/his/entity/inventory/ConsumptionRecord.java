package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity
@Table(name = "consumption_records")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class ConsumptionRecord extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(length = 100)
    private String department;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "item_id")
    private InventoryItem item;

    private Integer quantityUsed;

    @Column(nullable = false)
    private LocalDate consumptionDate;

    @Column(length = 100)
    private String patientReference;

    @Column(length = 100)
    private String consumptionType;   // MEDICINE_DISPENSED, LAB_REAGENT, OT_CONSUMABLE, etc.

    @Column(length = 500)
    private String remarks;
}
