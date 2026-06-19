package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity
@Table(name = "stock_transfers")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class StockTransfer extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String transferNumber;

    @Column(length = 150)
    private String sourceLocation;

    @Column(length = 150)
    private String destinationLocation;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "item_id")
    private InventoryItem item;

    @Column(length = 50)
    private String batchNumber;

    private Integer quantity;

    @Column(nullable = false)
    private LocalDate transferDate;

    @Column(length = 100)
    private String transferredBy;

    @Column(length = 500)
    private String remarks;

    @Column(nullable = false, length = 20)
    private String status = "COMPLETED";
}
