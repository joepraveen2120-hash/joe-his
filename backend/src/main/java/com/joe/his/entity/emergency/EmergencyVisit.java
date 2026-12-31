package com.joe.his.entity.emergency;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;

/** One patient in the emergency department, from the arrival until the patient leaves it. */
@Entity
@Table(name = "emergency_visits")
@Getter @Setter @NoArgsConstructor
public class EmergencyVisit extends BaseEntity {

    /** OPEN: here. BED: is to stay in the hospital and waits for a bed. CLOSED: has left the department. */
    public enum Status { OPEN, BED, CLOSED }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 40)
    private String visitNumber;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    /** Nobody knows who this is. The record of the patient only holds the place of the real one. */
    private Boolean unknownPerson;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Status status = Status.OPEN;

    // ── Arrival ───────────────────────────────────────────

    @Column(nullable = false)
    private LocalDateTime arrivedAt;

    /** WALKED, VEHICLE, AMBULANCE, POLICE or REFERRED */
    @Column(nullable = false, length = 20)
    private String arrivalMode = "WALKED";

    /** Name and what this person is to the patient */
    @Column(length = 120)
    private String broughtBy;

    @Column(length = 20)
    private String broughtByPhone;

    /** The hospital or doctor who sent the patient */
    @Column(length = 150)
    private String referredFrom;

    @Column(nullable = false, length = 500)
    private String complaint;

    /** "2 hours", "since yesterday" */
    @Column(length = 80)
    private String since;

    // ── Medico-legal case ─────────────────────────────────

    private Boolean medicoLegal;

    /** ROAD_ACCIDENT, ASSAULT, BURN, POISONING … */
    @Column(length = 30)
    private String legalKind;

    @Column(columnDefinition = "TEXT")
    private String legalStory;

    @Column(columnDefinition = "TEXT")
    private String legalInjuries;

    @Column(length = 120)
    private String policeStation;

    /** The number the police gave, and the officer */
    @Column(length = 120)
    private String policeReference;

    private LocalDateTime policeToldAt;

    @Column(length = 100)
    private String policeToldBy;

    /** Clothes, bullets or samples that were handed over */
    @Column(length = 500)
    private String legalEvidence;

    // ── Triage ────────────────────────────────────────────

    /** 1 at once … 5 not urgent */
    @Column(name = "triage_level")
    private Integer level;

    private LocalDateTime triagedAt;

    @Column(length = 100)
    private String triagedBy;

    @Column(length = 500)
    private String triageNote;

    // ── Where and by whom ─────────────────────────────────

    @Column(length = 40)
    private String place;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "doctor_id")
    private Doctor doctor;

    /** When a doctor saw the patient first */
    private LocalDateTime seenAt;

    /** Where minutes count: CHEST_PAIN, STROKE, TRAUMA or SEPSIS; see Pathways */
    @Column(length = 20)
    private String pathway;

    /** When each step of it was done, as an ISO time */
    @JdbcTypeCode(SqlTypes.JSON)
    private Map<String, String> pathwayTimes;

    // ── Assessment ────────────────────────────────────────

    @Column(columnDefinition = "TEXT")
    private String history;

    /** Illnesses, operations and medicines of before */
    @Column(columnDefinition = "TEXT")
    private String background;

    @Column(length = 300)
    private String airway;

    @Column(length = 300)
    private String breathing;

    @Column(length = 300)
    private String circulation;

    /** Consciousness, pupils, movement */
    @Column(length = 300)
    private String disability;

    /** The whole body, temperature, skin */
    @Column(length = 300)
    private String exposure;

    @Column(columnDefinition = "TEXT")
    private String examination;

    @Column(length = 500)
    private String diagnosis;

    @Column(length = 20)
    private String icd10Code;

    @Column(columnDefinition = "TEXT")
    private String plan;

    private LocalDateTime assessedAt;

    @Column(length = 100)
    private String assessedBy;

    // ── How it ends ───────────────────────────────────────

    /** HOME, ADMITTED, TRANSFERRED, LEFT, AGAINST_ADVICE, DIED or BROUGHT_DEAD */
    @Column(length = 20)
    private String outcome;

    private LocalDateTime decidedAt;

    @Column(length = 100)
    private String decidedBy;

    private LocalDateTime closedAt;

    /** GOOD, STABLE, SERIOUS or CRITICAL when leaving the department */
    @Column(length = 20)
    private String conditionAtEnd;

    /** What was done and how the patient is now */
    @Column(columnDefinition = "TEXT")
    private String summary;

    /** For the patient at home, or for the next team */
    @Column(columnDefinition = "TEXT")
    private String advice;

    /** When to come back at once */
    @Column(columnDefinition = "TEXT")
    private String warningSigns;

    private LocalDate reviewOn;

    /** The clinic or doctor to see then */
    @Column(length = 150)
    private String reviewWith;

    @Column(length = 150)
    private String sentTo;

    /** The ambulance and who goes with the patient */
    @Column(length = 150)
    private String transport;

    private LocalDateTime diedAt;

    @Column(length = 300)
    private String causeOfDeath;

    /** Of the medicines to take at home */
    private Long prescriptionId;

    /** The stay in the hospital that follows; PENDING until there is a bed */
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id")
    private Admission admission;

    /** What comes next: TRIAGE, DOCTOR, TREATMENT, BED or DONE. */
    @JsonProperty(access = JsonProperty.Access.READ_ONLY)
    public String getStep() {
        if (status == Status.CLOSED) return "DONE";
        if (status == Status.BED) return "BED";
        return level == null ? "TRIAGE" : seenAt == null ? "DOCTOR" : "TREATMENT";
    }
}
