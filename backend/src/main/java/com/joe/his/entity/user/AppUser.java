package com.joe.his.entity.user;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.master.Department;
import jakarta.persistence.*;
import lombok.*;

import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "app_users")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class AppUser extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 50)
    private String username;

    /** Accepted from the browser, never sent to it. */
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    @Column(nullable = false)
    private String password;

    @Column(nullable = false, length = 50)
    private String firstName;

    @Column(nullable = false, length = 50)
    private String lastName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "department_id")
    private Department department;

    @Column(length = 100)
    private String email;

    @Column(length = 15)
    private String phone;

    // Doctor-specific fields (only used when role = DOCTOR)
    @Column(length = 100)
    private String specialization;

    @Column(length = 50)
    private String licenseNumber;

    private java.math.BigDecimal consultationFee;

    // module-level permissions e.g. "PATIENTS_VIEW","PATIENTS_CREATE","BILLING_VIEW"
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "user_permissions", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "permission")
    @Builder.Default
    private Set<String> permissions = new HashSet<>();

    @Column(nullable = false)
    private String status = "ACTIVE";

    public enum Role {
        ADMIN, RECEPTIONIST, DOCTOR, NURSE,
        LAB_TECHNICIAN, RADIOLOGIST, PHARMACIST,
        CASHIER, INSURANCE_COORDINATOR
    }
}
