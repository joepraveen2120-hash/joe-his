package com.joe.his.service.bloodbank;

import java.util.List;
import java.util.Set;

/** Which blood fits whom. Groups are written "O+", "AB-". */
public final class BloodGroups {

    public static final List<String> ALL = List.of("O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-");

    private BloodGroups() {}

    public static boolean known(String group) { return group != null && ALL.contains(group); }

    /** Red cells: the patient must not get an A, B or D that the own cells do not have. */
    public static boolean redCellsFit(String donor, String patient) {
        if (!known(donor) || !known(patient)) return false;
        return antigens(patient).containsAll(antigens(donor)) && (positive(patient) || !positive(donor));
    }

    /** Plasma the other way round: it must hold no antibody against the cells of the patient. The rhesus factor does not count. */
    public static boolean plasmaFits(String donor, String patient) {
        return known(donor) && known(patient) && antigens(donor).containsAll(antigens(patient));
    }

    public static boolean fits(BloodRules.Component component, String donor, String patient) {
        return switch (component) {
            case RED_CELLS -> redCellsFit(donor, patient);
            // Cells and plasma together: only the same group is safe for both
            case WHOLE_BLOOD -> known(donor) && donor.equals(patient);
            default -> plasmaFits(donor, patient);
        };
    }

    private static Set<Character> antigens(String group) {
        return switch (group.substring(0, group.length() - 1)) { case "A" -> Set.of('A'); case "B" -> Set.of('B'); case "AB" -> Set.of('A', 'B'); default -> Set.of(); };
    }

    private static boolean positive(String group) { return group.endsWith("+"); }
}
