package com.joe.his.service.billing;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Something billable that another module recorded: a bed night, a lab test, a dispensed medicine…
 *
 * @param price null when the masters have no price for it; billing staff must then set one
 * @param fixed true once the charge can no longer change (a bed night that is over)
 */
public record Charge(String type, String sourceId, String code, String name, String category, String department,
                     LocalDate date, int quantity, BigDecimal price, BigDecimal taxPercent, boolean fixed) {

    /** Identifies the event across all bills, so it is never charged twice. */
    public String key() { return type + ":" + sourceId; }
}
