package com.joe.his.entity.pharmacy;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

@Entity
@Table(name = "pharmacy_order_items")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class PharmacyOrderItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id", nullable = false)
    @JsonIgnore
    private PharmacyOrder order;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "medicine_id")
    private Medicine medicine;

    // From prescription (doctor's instructions)
    @Column(length = 200)
    private String medicineName;

    @Column(length = 100)
    private String dose;

    @Column(length = 50)
    private String frequency;

    @Column(length = 50)
    private String route;

    @Column(length = 50)
    private String duration;

    @Column(length = 300)
    private String instructions;

    private Integer quantityPrescribed;

    private Integer quantityDispensed;

    private BigDecimal unitPrice;

    private BigDecimal lineTotal;

    private String batchNumber;
}
