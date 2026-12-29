package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "stock_batches")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class StockBatch extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "item_id", nullable = false)
    private InventoryItem item;

    @Column(nullable = false, length = 50)
    private String batchNumber;

    private LocalDate manufacturingDate;
    private LocalDate expiryDate;

    @Column(precision = 12, scale = 2)
    private BigDecimal purchaseCost;

    @Column(precision = 12, scale = 2)
    private BigDecimal sellingCost;

    private Integer quantityAvailable = 0;
    private Integer quantityReserved  = 0;
    private Integer quantityIssued    = 0;

    /** How much of this batch went into the stock without a goods receipt. The receipt of the same goods takes it off, so they count once. */
    private Integer withoutReceipt;

    @Column(nullable = false, length = 20)
    private String status = "ACTIVE";    // ACTIVE, EXPIRED, EXHAUSTED
}
