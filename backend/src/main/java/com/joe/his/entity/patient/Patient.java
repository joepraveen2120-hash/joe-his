package com.joe.his.entity.patient;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;

@Entity
@Table(name = "patients")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Patient extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String mrn;

    @Column(length = 10)
    private String title;

    @Column(nullable = false, length = 50)
    private String firstName;

    @Column(length = 50)
    private String middleName;

    @Column(nullable = false, length = 50)
    private String lastName;

    @Column(nullable = false)
    private String gender;

    @Column(nullable = false)
    private LocalDate dateOfBirth;

    @Column(length = 5)
    private String bloodGroup;

    @Column(length = 30)
    private String maritalStatus;

    @Column(length = 50)
    private String nationality;

    // Contact
    @Column(length = 15)
    private String phone;

    @Column(length = 15)
    private String alternatePhone;

    @Column(length = 100)
    private String email;

    // Address
    @Column(length = 200)
    private String addressLine1;

    @Column(length = 200)
    private String addressLine2;

    @Column(length = 50)
    private String city;

    @Column(length = 50)
    private String state;

    @Column(length = 50)
    private String country;

    @Column(length = 10)
    private String zipCode;

    // Emergency contact
    @Column(length = 100)
    private String emergencyContactName;

    @Column(length = 30)
    private String emergencyContactRelationship;

    @Column(length = 15)
    private String emergencyContactPhone;

    // Insurance
    @Column(length = 100)
    private String insurancePayer;

    @Column(length = 50)
    private String insurancePolicyNumber;

    @Column(length = 50)
    private String insuranceMemberId;

    private LocalDate insuranceValidityDate;
}
