package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity
@Table(name = "goods_receipt_notes")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class GoodsReceiptNote extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String grnNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "vendor_id")
    private Vendor vendor;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "po_id")
    private PurchaseOrder purchaseOrder;

    @Column(nullable = false)
    private LocalDate receivedDate;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "item_id")
    private InventoryItem item;

    @Column(length = 50)
    private String batchNumber;

    private LocalDate expiryDate;
    private LocalDate manufacturingDate;

    private Integer receivedQuantity;
    private Integer acceptedQuantity;
    private Integer rejectedQuantity;

    @Column(length = 500)
    private String remarks;

    @Column(nullable = false, length = 20)
    private String status = "PENDING";    // PENDING, ACCEPTED, REJECTED
}
