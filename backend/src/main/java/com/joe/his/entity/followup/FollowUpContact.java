package com.joe.his.entity.followup;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDate;
import java.time.LocalDateTime;

/** A call or message to the patient. */
@Entity
@Table(name = "follow_up_contacts")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class FollowUpContact extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "follow_up_id", nullable = false)
    @JsonIgnore
    private FollowUp followUp;

    @Column(nullable = false)
    private LocalDateTime contactedAt;

    @Column(length = 100)
    private String contactedBy;

    @Column(length = 20)
    private String channel;  // CALL, SMS, WHATSAPP, HOME_VISIT

    @Column(length = 30)
    private String result;  // REACHED, NO_ANSWER, WRONG_NUMBER, CALL_BACK

    @Column(length = 30)
    private String condition;  // BETTER, SAME, WORSE

    @Column(columnDefinition = "TEXT")
    private String symptoms;

    @Column(length = 20)
    private String medicationAdherence;  // TAKING, PARTLY, STOPPED

    @Builder.Default
    private Boolean escalated = false;

    @Column(columnDefinition = "TEXT")
    private String notes;

    private LocalDate nextContactOn;
}
