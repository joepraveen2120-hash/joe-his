package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;

@Entity @Table(name = "ot_billing")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtBilling extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDate billingDate;

    private Double otCharges;
    private Double surgeonCharges;
    private Double anesthesiologistCharges;
    private Double consumableCharges;
    private Double implantCharges;
    private Double nursingCharges;
    private Double miscCharges;
    private Double totalAmount;

    @Column(length = 30)
    private String paymentStatus; // PENDING, PARTIAL, PAID, WAIVED

    @Column(length = 100)
    private String billedBy;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
