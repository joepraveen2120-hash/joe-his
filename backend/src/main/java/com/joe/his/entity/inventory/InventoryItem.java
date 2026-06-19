package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;

@Entity
@Table(name = "inventory_items")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class InventoryItem extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String itemCode;

    @Column(nullable = false, length = 150)
    private String itemName;

    @Column(length = 150)
    private String genericName;

    @Column(length = 100)
    private String category;

    @Column(length = 100)
    private String subCategory;

    @Column(length = 50)
    private String unitOfMeasure;

    @Column(length = 150)
    private String manufacturer;

    @Column(length = 150)
    private String brand;

    @Column(length = 30)
    private String hsnCode;

    @Column(precision = 5, scale = 2)
    private BigDecimal gstPercentage;

    private Integer minimumStock;
    private Integer maximumStock;
    private Integer reorderLevel;
    private Integer currentStock = 0;

    @Column(length = 150)
    private String storageLocation;

    @Column(nullable = false, length = 20)
    private String status = "ACTIVE";
}
