package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity
@Table(name = "stock_returns")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class StockReturn extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 30)
    private String returnNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "item_id")
    private InventoryItem item;

    @Column(length = 50)
    private String batchNumber;

    private Integer quantity;

    @Column(length = 500)
    private String reason;

    @Column(length = 100)
    private String returnedBy;

    @Column(nullable = false)
    private LocalDate returnDate;

    @Column(nullable = false, length = 20)
    private String status = "RETURNED";
}
