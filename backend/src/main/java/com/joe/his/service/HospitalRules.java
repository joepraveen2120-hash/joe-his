package com.joe.his.service;

import com.joe.his.entity.common.HospitalSettings;
import com.joe.his.repository.common.HospitalSettingsRepository;
import com.joe.his.service.bloodbank.BloodGroups;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/** The name of the hospital and the rules it works by, as the page "Settings" keeps them. Until somebody saves that page the usual values count. */
@Service
@RequiredArgsConstructor
public class HospitalRules {

    /** The module of its entries in the activity log. */
    public static final String LOG = "SETTINGS";
    private static final int LONGEST_NAME = 40, MOST_PLACES = 80, DAY = 24 * 60;

    private final HospitalSettingsRepository repo;
    private final ActivityService activity;

    /** What the page sends. A part that is missing stays as it is. */
    public record Form(Paper paper, Emergency emergency, Theatre theatre, Blood blood) {}
    public record Paper(String name, String tagline, String address, String phone, String emergencyPhone, String email, String website, String registrationNumber, String gstNumber, String pharmacyLicence, String bloodLicence) {}
    public record Emergency(Integer level2Minutes, Integer level3Minutes, Integer level4Minutes, Integer level5Minutes, Integer bedWaitMinutes, List<String> places) {}
    public record Theatre(Integer cleaningMinutes, Integer lateOperationMinutes) {}
    public record Blood(Integer reserveHours, Map<String, Integer> minimum) {}

    @Transactional(readOnly = true)
    public HospitalSettings get() { return repo.findById(HospitalSettings.ONLY).orElseGet(HospitalSettings::new); }

    @Transactional
    public HospitalSettings save(Form form) {
        HospitalSettings s = get();
        List<String> changed = new ArrayList<>();
        if (form.paper != null) { paper(s, form.paper); changed.add("name and address"); }
        if (form.emergency != null) { emergency(s, form.emergency); changed.add("emergency"); }
        if (form.theatre != null) {
            s.setCleaningMinutes(between(form.theatre.cleaningMinutes, 0, 240, "The time for cleaning a theatre room"));
            s.setLateOperationMinutes(between(form.theatre.lateOperationMinutes, 5, DAY, "The time until an operation counts as not started"));
            changed.add("theatre");
        }
        if (form.blood != null) { blood(s, form.blood); changed.add("blood bank"); }
        if (changed.isEmpty()) return s;
        HospitalSettings saved = repo.save(s);
        activity.log(LOG, HospitalSettings.ONLY, "Settings changed", String.join(", ", changed));
        return saved;
    }

    private static void paper(HospitalSettings s, Paper p) {
        if (text(p.name) == null) throw ApiException.badRequest("Enter the name of the hospital");
        if (text(p.email) != null && !text(p.email).matches("\\S+@\\S+\\.\\S+")) throw ApiException.badRequest("This is not an e-mail address");
        s.setName(text(p.name));
        s.setTagline(text(p.tagline));
        s.setAddress(text(p.address));
        s.setPhone(text(p.phone));
        s.setEmergencyPhone(text(p.emergencyPhone));
        s.setEmail(text(p.email));
        s.setWebsite(text(p.website));
        s.setRegistrationNumber(text(p.registrationNumber));
        s.setGstNumber(text(p.gstNumber));
        s.setPharmacyLicence(text(p.pharmacyLicence));
        s.setBloodLicence(text(p.bloodLicence));
    }

    private static void emergency(HospitalSettings s, Emergency e) {
        int[] limits = {between(e.level2Minutes, 1, DAY, "The limit of level 2"), between(e.level3Minutes, 1, DAY, "The limit of level 3"), between(e.level4Minutes, 1, DAY, "The limit of level 4"), between(e.level5Minutes, 1, DAY, "The limit of level 5")};
        for (int i = 1; i < limits.length; i++)
            if (limits[i] < limits[i - 1]) throw ApiException.badRequest("Level " + (i + 2) + " is less urgent than level " + (i + 1) + ". Its limit cannot be shorter.");
        s.setLevel2Minutes(limits[0]);
        s.setLevel3Minutes(limits[1]);
        s.setLevel4Minutes(limits[2]);
        s.setLevel5Minutes(limits[3]);
        s.setBedWaitMinutes(between(e.bedWaitMinutes, 10, 7 * DAY, "The limit for a bed"));
        List<String> places = Optional.ofNullable(e.places).orElse(List.of()).stream().map(HospitalRules::text).filter(Objects::nonNull).toList();
        if (places.isEmpty()) throw ApiException.badRequest("The emergency needs at least one place for a patient");
        if (places.size() > MOST_PLACES) throw ApiException.badRequest("There can be up to " + MOST_PLACES + " places");
        Set<String> seen = new HashSet<>();
        for (String place : places) {
            if (place.length() > LONGEST_NAME) throw ApiException.badRequest("The name of a place can have up to " + LONGEST_NAME + " letters");
            if (!seen.add(place.toLowerCase(Locale.ROOT))) throw ApiException.badRequest("The place " + place + " is on the list twice");
        }
        s.setEmergencyPlaces(new ArrayList<>(places));
    }

    private static void blood(HospitalSettings s, Blood b) {
        s.setBloodReserveHours(between(b.reserveHours, 1, 14 * 24, "The time a unit is kept for its patient"));
        Map<String, Integer> minimum = new LinkedHashMap<>();
        for (String group : BloodGroups.ALL) {
            Integer units = b.minimum == null ? null : b.minimum.get(group);
            minimum.put(group, units == null ? 0 : between(units, 0, 500, "The minimum of " + group));
        }
        s.setBloodMinimum(minimum);
    }

    private static int between(Integer value, int least, int most, String what) {
        if (value == null || value < least || value > most) throw ApiException.badRequest(what + " must be between " + least + " and " + most);
        return value;
    }

    private static String text(String value) { return value == null || value.isBlank() ? null : value.strip(); }
}
