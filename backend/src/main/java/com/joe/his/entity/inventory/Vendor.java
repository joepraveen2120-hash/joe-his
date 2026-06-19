package com.joe.his.entity.inventory;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "vendors")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Vendor extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String vendorCode;

    @Column(nullable = false, length = 150)
    private String vendorName;

    @Column(length = 100)
    private String contactPerson;

    @Column(length = 20)
    private String phoneNumber;

    @Column(length = 100)
    private String email;

    @Column(length = 30)
    private String gstNumber;

    @Column(length = 20)
    private String panNumber;

    @Column(length = 500)
    private String address;

    @Column(length = 100)
    private String paymentTerms;

    @Column(nullable = false, length = 20)
    private String status = "ACTIVE";
}
