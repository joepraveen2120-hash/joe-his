package com.joe.his.entity.pharmacy;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Entity
@Table(name = "pharmacy_orders")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class PharmacyOrder extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 25)
    private String orderNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id")
    private Doctor doctor;

    @Column(length = 50)
    private String consultationId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Status status = Status.PENDING;

    @Column(length = 500)
    private String notes;

    @Column(length = 100)
    private String dispensedBy;

    private LocalDateTime dispensedAt;

    @Column(length = 100)
    private String verifiedBy;

    private LocalDateTime verifiedAt;

    private BigDecimal totalAmount;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @OrderBy("id")
    @Builder.Default
    private List<PharmacyOrderItem> items = new ArrayList<>();

    public enum Status {
        PENDING, VERIFIED, DISPENSED, CANCELLED;

        /** What the pharmacy still has to do. */
        public static final Set<Status> OPEN = Set.of(PENDING, VERIFIED);
    }
}
