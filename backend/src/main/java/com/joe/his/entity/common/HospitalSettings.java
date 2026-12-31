package com.joe.his.entity.common;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Who the hospital is, as its papers name it, and the rules its pages work by. There is one row. */
@Entity
@Table(name = "hospital_settings")
@Getter @Setter @NoArgsConstructor
public class HospitalSettings extends BaseEntity {

    public static final Long ONLY = 1L;

    @Id
    private Long id = ONLY;

    // ── On every printed paper ────────────────────────────

    @Column(nullable = false, length = 100)
    private String name = "Joe HIS";

    /** The small line below the name. */
    @Column(length = 150)
    private String tagline = "Multi-Specialty Hospital";

    @Column(length = 300)
    private String address;

    @Column(length = 60)
    private String phone;

    @Column(length = 60)
    private String emergencyPhone;

    @Column(length = 100)
    private String email;

    @Column(length = 100)
    private String website;

    @Column(length = 60)
    private String registrationNumber;

    @Column(length = 30)
    private String gstNumber;

    /** Stands on the labels of the medicines. */
    @Column(length = 60)
    private String pharmacyLicence;

    /** Stands on the labels of the blood units. */
    @Column(length = 60)
    private String bloodLicence;

    // ── Emergency ─────────────────────────────────────────

    /** Within how many minutes a doctor sees a patient of level 2, 3, 4 and 5. Level 1 is seen at once. */
    @Column(nullable = false)
    private Integer level2Minutes = 10;

    @Column(nullable = false)
    private Integer level3Minutes = 30;

    @Column(nullable = false)
    private Integer level4Minutes = 60;

    @Column(nullable = false)
    private Integer level5Minutes = 120;

    /** How long a patient of the emergency may wait for a bed. */
    @Column(nullable = false)
    private Integer bedWaitMinutes = 240;

    /** Where patients are treated. One place holds one patient. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    private List<String> emergencyPlaces = new ArrayList<>(List.of("Resuscitation 1", "Resuscitation 2", "Bay 1", "Bay 2", "Bay 3", "Bay 4", "Bay 5", "Bay 6", "Minor 1", "Minor 2", "Plaster room", "Isolation"));

    // ── Theatre ───────────────────────────────────────────

    /** For cleaning the room and laying out the next instruments. */
    @Column(nullable = false)
    private Integer cleaningMinutes = 20;

    /** So long after its planned time an operation counts as not started. */
    @Column(nullable = false)
    private Integer lateOperationMinutes = 60;

    // ── Blood bank ────────────────────────────────────────

    /** How long a cross-matched unit is kept for its patient. The sample is not valid any longer either. */
    @Column(nullable = false)
    private Integer bloodReserveHours = 72;

    /** The red cells the bank wants to have at least, by blood group. */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    private Map<String, Integer> bloodMinimum = new LinkedHashMap<>(Map.of("O+", 8, "O-", 4, "A+", 5, "A-", 2, "B+", 8, "B-", 2, "AB+", 2, "AB-", 1));

    /** Minutes until a doctor must have seen the patient. */
    public int minutesFor(int level) {
        return switch (level) { case 1 -> 0; case 2 -> level2Minutes; case 3 -> level3Minutes; case 4 -> level4Minutes; default -> level5Minutes; };
    }
}
