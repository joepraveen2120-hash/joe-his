package com.joe.his.entity.pharmacy;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "medicines")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Medicine extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String medicineCode;

    @Column(nullable = false, length = 100)
    private String medicineName;

    @Column(length = 100)
    private String genericName;

    @Column(length = 50)
    private String category;

    @Column(length = 50)
    private String strength;

    @Column(length = 50)
    private String dosageForm;

    @Column(length = 100)
    private String manufacturer;

    @Column(length = 50)
    private String batchNumber;

    private LocalDate expiryDate;

    private Integer stock;

    private Integer reorderLevel;

    private BigDecimal unitPrice;

    private BigDecimal sellingPrice;

    @Column(length = 100)
    private String location;

    @Column(nullable = false)
    private String status = "ACTIVE";
}
