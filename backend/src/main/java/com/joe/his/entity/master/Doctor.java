package com.joe.his.entity.master;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "doctors")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Doctor extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String doctorId;

    @Column(nullable = false, length = 50)
    private String firstName;

    @Column(nullable = false, length = 50)
    private String lastName;

    private String gender;
    private LocalDate dob;

    @Column(length = 100)
    private String qualification;

    @Column(length = 100)
    private String specialization;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "department_id")
    private Department department;

    @Column(unique = true, length = 50)
    private String licenseNumber;

    @Column(length = 15)
    private String mobile;

    @Column(length = 100)
    private String email;

    private BigDecimal consultationFee;
    private LocalDate joiningDate;

    @Column(nullable = false)
    private String status = "ACTIVE";
}
