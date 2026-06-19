package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity
@Table(name = "purchase_requisitions")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class PurchaseRequisition extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String prNumber;

    @Column(nullable = false)
    private LocalDate requestDate;

    @Column(length = 100)
    private String department;

    @Column(length = 100)
    private String requestedBy;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "item_id")
    private InventoryItem item;

    private Integer quantity;

    @Column(length = 20)
    private String priority = "NORMAL";   // LOW, NORMAL, HIGH, URGENT

    @Column(length = 500)
    private String remarks;

    @Column(nullable = false, length = 20)
    private String status = "PENDING";    // PENDING, APPROVED, REJECTED, ORDERED
}
