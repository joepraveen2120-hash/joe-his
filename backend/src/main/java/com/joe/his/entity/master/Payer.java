package com.joe.his.entity.master;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "payers")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Payer extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String payerCode;

    @Column(nullable = false, length = 100)
    private String payerName;

    // CASH, INSURANCE, CORPORATE, GOVERNMENT, NGO
    @Column(nullable = false, length = 30)
    private String payerType;

    @Column(length = 200)
    private String address;

    @Column(length = 20)
    private String phone;

    @Column(length = 100)
    private String email;

    @Column(length = 100)
    private String contactPerson;

    @Column(length = 20)
    private String contactPhone;

    // discount % offered by this payer
    private Double discountPercent;

    // credit limit in currency
    private Double creditLimit;

    @Column(length = 500)
    private String notes;

    @Column(nullable = false)
    private String status = "ACTIVE";
}
