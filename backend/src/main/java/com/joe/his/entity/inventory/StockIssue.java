package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity
@Table(name = "stock_issues")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class StockIssue extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String issueNumber;

    @Column(length = 100)
    private String department;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "item_id")
    private InventoryItem item;

    @Column(length = 50)
    private String batchNumber;

    private Integer quantity;

    @Column(nullable = false)
    private LocalDate issueDate;

    @Column(length = 100)
    private String issuedBy;

    @Column(length = 500)
    private String remarks;

    @Column(nullable = false, length = 20)
    private String status = "ISSUED";
}
