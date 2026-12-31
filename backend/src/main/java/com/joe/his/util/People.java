package com.joe.his.util;

import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;

import java.util.stream.Collectors;
import java.util.stream.Stream;

public final class People {

    private People() {}

    public static String name(Patient p) { return p == null ? null : join(p.getFirstName(), p.getLastName()); }
    public static String name(Doctor d)  { return d == null ? null : "Dr. " + join(d.getFirstName(), d.getLastName()); }

    /** The number of the record as people read it: "MRN 20261229001" */
    public static String number(Patient p) { return p == null || p.getMrn() == null ? "" : p.getMrn().replaceFirst("^MRN[\\s-]*", "MRN "); }

    private static String join(String... parts) {
        return Stream.of(parts).filter(s -> s != null && !s.isBlank()).collect(Collectors.joining(" "));
    }
}
