package com.joe.his.util;

import java.math.BigDecimal;
import java.math.RoundingMode;

public final class Money {

    public static final BigDecimal ZERO = BigDecimal.ZERO.setScale(2);

    private Money() {}

    public static BigDecimal of(BigDecimal v) { return v == null ? ZERO : v.setScale(2, RoundingMode.HALF_UP); }
    public static BigDecimal of(Double v)     { return v == null ? ZERO : of(BigDecimal.valueOf(v)); }

    public static BigDecimal percent(BigDecimal amount, BigDecimal pct) {
        return pct == null ? ZERO : of(amount.multiply(pct).divide(BigDecimal.valueOf(100), 4, RoundingMode.HALF_UP));
    }

    /** As people read it: ₹1,20,000, with paise only when there are some. */
    public static String rupees(BigDecimal v) {
        String text = of(v).abs().toPlainString();
        String whole = text.substring(0, text.length() - 3), paise = text.substring(text.length() - 2);
        if (whole.length() > 3) {
            int cut = whole.length() - 3;
            whole = whole.substring(0, cut).replaceAll("(?<=\\d)(?=(\\d\\d)+$)", ",") + "," + whole.substring(cut);
        }
        return (of(v).signum() < 0 ? "-₹" : "₹") + whole + ("00".equals(paise) ? "" : "." + paise);
    }

    public static boolean positive(BigDecimal v) { return v != null && v.signum() > 0; }
}
