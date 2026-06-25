package com.joe.his.entity.nursing;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "abnormal_finding_escalations")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class AbnormalFindingEscalation extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    private LocalDateTime escalationDateTime;

    @Column(length = 100)
    private String triggerType;

    @Column(columnDefinition = "TEXT")
    private String criticalFinding;

    @Column(length = 100)
    private String doctorNotified;

    private LocalDateTime notificationTime;

    @Column(columnDefinition = "TEXT")
    private String actionTaken;

    @Column(length = 100)
    private String acknowledgedBy;

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
