package com.joe.his.entity.emergency;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import lombok.*;

/** One reading of the vital signs. */
@Entity
@Table(name = "emergency_observations")
@Getter @Setter @NoArgsConstructor
public class EmergencyObservation extends EmergencyEntry {

    private Double temperature;
    private Integer pulse;
    private Integer systolic;
    private Integer diastolic;
    private Integer respiratoryRate;
    private Integer spo2;
    /** Glasgow Coma Scale, 3 to 15 */
    private Integer gcs;
    private Integer painScore;
    private Integer bloodSugar;
    private Double weight;

    /** "4 L by mask", empty on room air */
    @Column(length = 60)
    private String oxygen;

    @Column(length = 300)
    private String note;

    @JsonIgnore
    public boolean isEmpty() {
        return temperature == null && pulse == null && systolic == null && respiratoryRate == null && spo2 == null && gcs == null && painScore == null && bloodSugar == null && weight == null;
    }
}
