package com.joe.his.entity.user;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.master.Department;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "app_users")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class AppUser extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 50)
    private String username;

    @Column(nullable = false)
    private String password;

    @Column(nullable = false, length = 50)
    private String firstName;

    @Column(nullable = false, length = 50)
    private String lastName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private Role role;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "department_id")
    private Department department;

    @Column(length = 100)
    private String email;

    @Column(length = 15)
    private String phone;

    @Column(nullable = false)
    private String status = "ACTIVE";

    public enum Role {
        ADMIN, RECEPTIONIST, DOCTOR, NURSE,
        LAB_TECHNICIAN, RADIOLOGIST, PHARMACIST,
        CASHIER, INSURANCE_COORDINATOR
    }
}
