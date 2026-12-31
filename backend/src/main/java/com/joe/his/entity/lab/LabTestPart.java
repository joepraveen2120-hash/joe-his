package com.joe.his.entity.lab;

import com.fasterxml.jackson.annotation.JsonInclude;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import lombok.*;

/** One measured value of a test with its limits. */
@Embeddable
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @EqualsAndHashCode
@JsonInclude(JsonInclude.Include.NON_NULL)
public class LabTestPart {

    /** The short name in a written result, like K in "K 4.1, Na 139". Empty when the test measures only one value. */
    @Column(length = 30)
    private String part;

    /** The name on the screens and papers, like Potassium. Empty: the same as the short one. */
    @Column(length = 60)
    private String name;

    @Column(length = 30)
    private String unit;

    /** "3.5-5.0", "< 200", "> 40" or "M 13-17, F 12-15". */
    @Column(name = "normal_range", length = 60)
    private String normal;

    /** Below and above these numbers the ward is told at once. */
    private Double criticalLow;
    private Double criticalHigh;
}
