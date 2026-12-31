package com.joe.his.service.bloodbank;

import com.joe.his.entity.bloodbank.BloodDonation;
import com.joe.his.entity.bloodbank.BloodDonor;
import com.joe.his.util.ApiException;

import java.time.LocalDate;
import java.time.Period;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** The limits for giving blood and how long it keeps, modelled on the Indian guideline of 2017 for choosing donors. The doctor of the blood bank decides. */
public final class BloodRules {

    /** What can be made of one bag. */
    public enum Component {
        WHOLE_BLOOD("whole blood", 35, "Whole Blood (1 unit)"),
        RED_CELLS("red cells", 42, "Packed Red Cells (1 unit)"),
        PLASMA("plasma", 365, "Fresh Frozen Plasma (1 unit)"),
        PLATELETS("platelets", 5, "Platelet Concentrate (1 unit)"),
        CRYO("cryoprecipitate", 365, "Cryoprecipitate (1 unit)");

        public final String label, service;
        /** Keeps so many days after the donation. */
        public final int days;

        Component(String label, int days, String service) {
            this.label = label;
            this.days = days;
            this.service = service;
        }

        /** Holds red cells, so it needs a cross-match and must not get warm. */
        public boolean hasCells() { return this == WHOLE_BLOOD || this == RED_CELLS; }

        public static Component of(String name) {
            try { return valueOf(String.valueOf(name)); } catch (IllegalArgumentException e) { throw ApiException.badRequest("Choose what is needed: red cells, plasma or platelets"); }
        }
    }

    /**
     * @param part    where it stands on the page: LATELY, MONTHS or EVER
     * @param days    so long the donor has to wait after a yes; null means for ever
     * @param fromAge asked only from this age on, and only before the first donation; 0 is for everybody
     */
    public record Question(String key, String part, String text, Integer days, boolean womenOnly, int fromAge) {
        Question(String key, String part, String text, Integer days) { this(key, part, text, days, false, 0); }
    }

    public static final int OLDEST_FIRST_TIME = 60;

    private static final List<Question> QUESTIONS = List.of(
            new Question("ill", "LATELY", "Fever, cough, cold, diarrhoea or another infection in the last 2 weeks", 14),
            new Question("antibiotic", "LATELY", "Antibiotics or a blood thinner in the last 2 weeks", 14),
            new Question("vaccine", "LATELY", "A vaccination in the last 4 weeks", 28),
            new Question("aspirin", "LATELY", "Aspirin or a similar pain killer in the last 3 days", 3),
            new Question("alcohol", "LATELY", "Alcohol in the last 24 hours", 1),
            new Question("tired", "LATELY", "No meal in the last 4 hours, a night without sleep, or heavy work or a long drive in the next 24 hours", 1),
            new Question("malaria", "MONTHS", "Malaria in the last 3 months", 90),
            new Question("dengue", "MONTHS", "Dengue or chikungunya in the last 6 months", 183),
            new Question("smallOperation", "MONTHS", "A small operation or a tooth pulled in the last 6 months", 183),
            new Question("operation", "MONTHS", "A large operation or a blood transfusion in the last 12 months", 365),
            new Question("tattoo", "MONTHS", "Tattoo, piercing or acupuncture in the last 12 months", 365),
            new Question("contact", "MONTHS", "Contact with the blood of another person, or somebody with hepatitis at home, in the last 12 months", 365),
            new Question("typhoid", "MONTHS", "Typhoid, or hepatitis A or E, in the last 12 months", 365),
            new Question("bite", "MONTHS", "Vaccination after an animal bite, or immunoglobulin, in the last 12 months", 365),
            new Question("tuberculosis", "MONTHS", "Tuberculosis in the last 2 years, also when it was treated", 730),
            new Question("loss", "MONTHS", "A pregnancy that ended early in the last 6 months", 183, true, 0),
            new Question("pregnant", "MONTHS", "Pregnant, breast-feeding, or gave birth in the last 12 months", 365, true, 0),
            new Question("infection", "EVER", "Hepatitis B or C, HIV or syphilis at any time, a partner with HIV, or drugs injected without a doctor", null),
            new Question("chronic", "EVER", "Heart, kidney or liver disease, cancer, epilepsy, or a bleeding disorder", null),
            new Question("insulin", "EVER", "Asthma attacks, or diabetes treated with insulin", null),
            new Question("first", "EVER", "The first blood donation of all, at the age of more than " + OLDEST_FIRST_TIME, null, false, OLDEST_FIRST_TIME + 1));

    /** What this donor is asked. @param first has not given blood here yet */
    public static List<Question> questionsFor(BloodDonor d, boolean first, LocalDate today) {
        return QUESTIONS.stream().filter(q -> !(q.womenOnly() && "MALE".equals(d.getGender())) && (q.fromAge() == 0 || first && age(d, today) >= q.fromAge())).toList();
    }

    private static int age(BloodDonor d, LocalDate today) { return Period.between(d.getDateOfBirth(), today).getYears(); }

    public static final int YOUNGEST = 18, OLDEST = 65, MEN_WAIT = 90, WOMEN_WAIT = 120, LOW_IRON_WAIT = 90;
    public static final double LEAST_WEIGHT = 45, WEIGHT_FOR_LARGE_BAG = 55, LEAST_HAEMOGLOBIN = 12.5, HIGHEST_TEMPERATURE = 37;
    /** So long blood may be out of the fridge and still go back into it. */
    public static final int OUT_OF_FRIDGE_MINUTES = 30;

    private BloodRules() {}

    /** @param from the first day the donor may come again, null when only the limits of today were missed */
    public record Verdict(List<String> reasons, LocalDate from, boolean never) {
        public boolean fit() { return reasons.isEmpty(); }
    }

    /** Compares the check of today with the limits. */
    public static Verdict judge(BloodDonor d, LocalDate lastTaken, BloodDonation c, LocalDate today) {
        List<String> why = new ArrayList<>();
        LocalDate from = null;
        boolean never = false;
        int age = age(d, today);
        if (age < YOUNGEST) { why.add("younger than " + YOUNGEST); from = d.getDateOfBirth().plusYears(YOUNGEST); }
        if (age > OLDEST) { why.add("older than " + OLDEST); never = true; }
        LocalDate again = again(d, lastTaken);
        if (again != null && again.isAfter(today)) { why.add("gave blood less than " + pause(d) + " days ago"); from = later(from, again); }
        if (c.getWeight() < LEAST_WEIGHT) why.add("weighs less than 45 kg");
        if (c.getHaemoglobin() < LEAST_HAEMOGLOBIN) { why.add("haemoglobin below 12.5 g/dL"); from = later(from, today.plusDays(LOW_IRON_WAIT)); }
        if (c.getSystolic() < 100 || c.getSystolic() > 140 || c.getDiastolic() < 60 || c.getDiastolic() > 90) why.add("blood pressure " + c.getSystolic() + "/" + c.getDiastolic());
        if (c.getPulse() < 60 || c.getPulse() > 100) why.add("pulse " + c.getPulse());
        if (c.getTemperature() > HIGHEST_TEMPERATURE) why.add("temperature " + c.getTemperature() + " °C");
        for (Question q : QUESTIONS) {
            if (c.getAnswers() == null || !c.getAnswers().contains(q.key())) continue;
            why.add(Character.toLowerCase(q.text().charAt(0)) + q.text().substring(1));
            if (q.days() == null) never = true;
            else from = later(from, today.plusDays(q.days()));
        }
        return new Verdict(why, never ? null : from, never);
    }

    /** The day from which this donor may give again. */
    public static LocalDate again(BloodDonor d, LocalDate lastTaken) { return lastTaken == null ? null : lastTaken.plusDays(pause(d)); }

    /** So many days lie between two donations. */
    public static int pause(BloodDonor d) { return "MALE".equals(d.getGender()) ? MEN_WAIT : WOMEN_WAIT; }

    private static LocalDate later(LocalDate a, LocalDate b) { return a == null || b.isAfter(a) ? b : a; }

    /** So many characters of the number on a bag are enough when it is typed, counted as they stand on the label: of DN-20261226-00041-1 it is "041-1". */
    public static final int LAST_CHARACTERS = 5;

    /** Is this the bag? Its number was scanned, or somebody typed the end of it. Dashes, spaces and small letters make no difference. */
    public static boolean isBag(String typed, String unitNumber) {
        String end = plain(typed), whole = plain(unitNumber);
        return end.equals(whole) || typed.trim().length() >= LAST_CHARACTERS && !end.isEmpty() && whole.endsWith(end);
    }

    private static String plain(String number) { return number.replaceAll("[^A-Za-z0-9]", "").toUpperCase(Locale.ROOT); }
}
