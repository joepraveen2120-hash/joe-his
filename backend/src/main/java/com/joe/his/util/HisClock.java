package com.joe.his.util;

import java.time.LocalDate;
import java.time.LocalDateTime;

/**
 * The time the workflow services write on records. It is always the real time, except while the demo data is
 * being created: each demo event then runs at the moment it is supposed to have happened.
 */
public final class HisClock {

    private static final ThreadLocal<LocalDateTime> SIMULATED = new ThreadLocal<>();

    private HisClock() {}

    public static LocalDateTime now() {
        LocalDateTime simulated = SIMULATED.get();
        return simulated != null ? simulated : LocalDateTime.now();
    }

    public static LocalDate today() { return now().toLocalDate(); }

    /** Runs the action as if it were the given time. Only affects the calling thread. */
    public static void at(LocalDateTime time, Runnable action) {
        LocalDateTime before = SIMULATED.get();
        SIMULATED.set(time);
        try {
            action.run();
        } finally {
            if (before == null) SIMULATED.remove(); else SIMULATED.set(before);
        }
    }
}
