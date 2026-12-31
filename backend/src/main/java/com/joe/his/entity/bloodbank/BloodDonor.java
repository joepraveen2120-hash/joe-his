package com.joe.his.entity.bloodbank;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;

/** Somebody who gives blood. Only the blood bank reads this, never a ward. */
@Entity
@Table(name = "blood_donors")
@Getter @Setter @NoArgsConstructor
public class BloodDonor extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 40)
    private String donorNumber;

    @Column(nullable = false, length = 60)
    private String firstName;

    @Column(length = 60)
    private String lastName;

    @Column(nullable = false, length = 10)
    private String gender;

    @Column(nullable = false)
    private LocalDate dateOfBirth;

    @Column(nullable = false, length = 20)
    private String phone;

    @Column(length = 100)
    private String email;

    @Column(length = 300)
    private String address;

    /** As the donor says, until the bank has tested it. */
    @Column(length = 5)
    private String bloodGroup;

    private Boolean groupTested;

    /** Not before this day, after an illness, a tattoo, a low haemoglobin … */
    private LocalDate deferredUntil;

    /** Must never give blood again. */
    private Boolean excluded;

    @Column(length = 300)
    private String deferReason;

    @Column(length = 300)
    private String note;
}
