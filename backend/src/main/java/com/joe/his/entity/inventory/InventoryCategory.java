package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "inventory_categories")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class InventoryCategory extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String categoryCode;

    @Column(nullable = false, length = 100)
    private String categoryName;

    @Column(length = 255)
    private String description;

    @Column(nullable = false, length = 20)
    private String status = "ACTIVE";
}
