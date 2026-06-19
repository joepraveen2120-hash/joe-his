package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "purchase_orders")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class PurchaseOrder extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String poNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "vendor_id")
    private Vendor vendor;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "pr_id")
    private PurchaseRequisition purchaseRequisition;

    @Column(nullable = false)
    private LocalDate poDate;

    private LocalDate expectedDeliveryDate;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "item_id")
    private InventoryItem item;

    private Integer quantity;

    @Column(precision = 12, scale = 2)
    private BigDecimal rate;

    @Column(precision = 5, scale = 2)
    private BigDecimal taxPercent;

    @Column(precision = 5, scale = 2)
    private BigDecimal discountPercent;

    @Column(precision = 14, scale = 2)
    private BigDecimal totalAmount;

    @Column(nullable = false, length = 20)
    private String status = "PENDING";    // PENDING, SENT, RECEIVED, CANCELLED
}
