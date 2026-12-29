package com.joe.his.entity.icu;

import jakarta.persistence.*;
import lombok.*;

/** Family meeting and any decision about the level of care. */
@Entity
@Table(name = "icu_counselling")
@Getter @Setter @NoArgsConstructor
public class IcuCounselling extends IcuEntry {

    @Column(length = 100)
    private String familyMember;

    @Column(length = 50)
    private String relation;

    @Column(length = 100)
    private String condition;  // what the family was told

    @Column(columnDefinition = "TEXT")
    private String discussion;

    @Column(columnDefinition = "TEXT")
    private String decision;

    @Column(length = 20)
    private String codeStatus;

    @Column(length = 100)
    private String consentTaken;
}
