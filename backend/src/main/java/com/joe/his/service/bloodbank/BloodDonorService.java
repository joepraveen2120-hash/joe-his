package com.joe.his.service.bloodbank;

import com.joe.his.entity.bloodbank.*;
import com.joe.his.entity.bloodbank.BloodDonation.Status;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.bloodbank.*;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.ActivityService;
import com.joe.his.service.Locks;
import com.joe.his.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.joe.his.util.BodyMapper.*;

/** The donors and what they gave: check, bag, tests, release. */
@Service
@RequiredArgsConstructor
@Transactional
public class BloodDonorService {

    public static final String LOG = "BLOOD_DONOR";
    private static final Set<Status> TAKEN = EnumSet.of(Status.TAKEN, Status.TESTED, Status.RELEASED, Status.REJECTED);
    private static final Map<String, String> TESTS = new LinkedHashMap<>();
    static {
        TESTS.put("hiv", "HIV");
        TESTS.put("hepatitisB", "hepatitis B");
        TESTS.put("hepatitisC", "hepatitis C");
        TESTS.put("syphilis", "syphilis");
        TESTS.put("malaria", "malaria");
    }
    private static final int DONORS = 8;

    private final BloodDonorRepository donors;
    private final BloodDonationRepository donations;
    private final BloodUnitRepository units;
    private final PatientRepository patients;
    private final ActivityService activity;
    private final Locks locks;
    private final PermissionGuard perm;
    private final BodyMapper mapper;

    // ── Donors ────────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> list() {
        Map<Long, List<BloodDonation>> given = donations.findAllByOrderByCheckedAtDescIdDesc().stream().collect(Collectors.groupingBy(d -> d.getDonor().getId()));
        return donors.findAllByOrderByFirstNameAscLastNameAscIdAsc().stream().map(d -> row(d, given.getOrDefault(d.getId(), List.of()))).toList();
    }

    private static Map<String, Object> row(BloodDonor d, List<BloodDonation> visits) {
        List<BloodDonation> taken = visits.stream().filter(x -> TAKEN.contains(x.getStatus())).toList();
        LocalDate last = lastTaken(visits), from = Stream.of(Optional.ofNullable(BloodRules.again(d, last)), Optional.ofNullable(d.getDeferredUntil())).flatMap(Optional::stream).max(Comparator.naturalOrder()).orElse(null), today = HisClock.today();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("donor", d);
        out.put("donations", taken.size());
        out.put("lastTaken", last);
        out.put("mayGiveFrom", from);
        out.put("state", Boolean.TRUE.equals(d.getExcluded()) ? "EXCLUDED" : d.getDeferredUntil() != null && d.getDeferredUntil().isAfter(today) ? "DEFERRED" : from != null && from.isAfter(today) ? "WAITS" : "READY");
        return out;
    }

    private static LocalDate lastTaken(List<BloodDonation> visits) {
        return visits.stream().filter(x -> TAKEN.contains(x.getStatus())).map(x -> x.getTakenAt().toLocalDate()).max(Comparator.naturalOrder()).orElse(null);
    }

    @Transactional(readOnly = true)
    public Map<String, Object> view(Long id) {
        BloodDonor d = find(id);
        List<BloodDonation> visits = donations.findByDonorIdOrderByCheckedAtDescIdDesc(id);
        Map<String, Object> out = row(d, visits);
        out.put("visits", visits.stream().map(this::withUnits).toList());
        out.put("questions", BloodRules.questionsFor(d, lastTaken(visits) == null, HisClock.today()));
        out.put("waitDays", BloodRules.pause(d));
        out.put("timeline", activity.timeline(LOG, id));
        return out;
    }

    /** @param id null for a new donor */
    public BloodDonor save(Long id, Map<String, Object> body) {
        BloodDonor d = id == null ? new BloodDonor() : find(id);
        required(body, "firstName", "The first name");
        required(body, "phone", "The phone number");
        if (!Set.of("MALE", "FEMALE", "OTHER").contains(String.valueOf(str(body, "gender")))) throw ApiException.badRequest("Choose the sex");
        required(body, "dateOfBirth", "The date of birth");
        if (str(body, "bloodGroup") != null && !BloodGroups.known(str(body, "bloodGroup"))) throw ApiException.badRequest("There is no such blood group");
        // What the bank tested counts more than what somebody types
        String tested = Boolean.TRUE.equals(d.getGroupTested()) ? d.getBloodGroup() : null;
        mapper.apply(d, body, "donorNumber", "groupTested", "deferredUntil", "excluded", "deferReason");
        if (tested != null) d.setBloodGroup(tested);
        if (d.getDateOfBirth().isAfter(HisClock.today())) throw ApiException.badRequest("Check the date of birth");
        if (id == null) {
            if (!bool(body, "sure")) twice(d);
            d.setDonorNumber(Numbers.temporary());
            donors.save(d);
            d.setDonorNumber(Numbers.of("BD", d.getId()));
        }
        activity.log(LOG, d.getId(), id == null ? "Donor registered" : "Details changed", null);
        return d;
    }

    /** A donor who is excluded must not come back under a second record. */
    private void twice(BloodDonor d) {
        List<Map<String, Object>> same = donors.findAll().stream()
                .filter(x -> digits(x.getPhone()).equals(digits(d.getPhone())) || x.getFirstName().equalsIgnoreCase(d.getFirstName()) && x.getDateOfBirth().equals(d.getDateOfBirth()))
                .limit(5).map(x -> Map.<String, Object>of("id", x.getId(), "name", name(x), "number", x.getDonorNumber(), "phone", x.getPhone())).toList();
        if (!same.isEmpty()) throw ApiException.question("known", same.size() == 1 ? "A donor with this phone number or name and birthday is registered already." : same.size() + " donors with this phone number or name and birthday are registered already.", Map.of("donors", same));
    }

    public void defer(Long id, Map<String, Object> body) {
        BloodDonor d = find(id);
        d.setDeferReason(required(body, "reason", "The reason"));
        boolean never = bool(body, "never");
        LocalDate until = never ? null : day(required(body, "until", "The day from which the donor may come again"));
        if (until != null && !until.isAfter(HisClock.today())) throw ApiException.badRequest("Choose a day in the future");
        d.setExcluded(never);
        d.setDeferredUntil(until);
        activity.log(LOG, id, never ? "Must not give blood any more" : "Sent away until " + Dates.day(until), d.getDeferReason());
    }

    public void allow(Long id, String reason) {
        BloodDonor d = find(id);
        if (donations.findByDonorIdOrderByCheckedAtDescIdDesc(id).stream().anyMatch(BloodDonation::isInfected)) throw ApiException.conflict("A test of this donor was positive. The donor must not give blood again.");
        d.setExcluded(false);
        d.setDeferredUntil(null);
        d.setDeferReason(null);
        activity.log(LOG, id, "May give blood again", reason);
    }

    // ── One donation ──────────────────────────────────────────────────────────

    /** The questions and measurements before the bag. Whoever is not fit is sent away with the reason and the day to come again. */
    public BloodDonation check(Long donorId, Map<String, Object> body) {
        locks.task(DONORS);
        BloodDonor d = find(donorId);
        if (Boolean.TRUE.equals(d.getExcluded())) throw ApiException.conflict("This donor must not give blood any more: " + d.getDeferReason());
        List<BloodDonation> before = donations.findByDonorIdOrderByCheckedAtDescIdDesc(donorId);
        if (before.stream().anyMatch(x -> x.getStatus() == Status.CHECKED)) throw ApiException.conflict("This donor is checked already. Take the blood, or end that visit.");
        if (d.getDeferredUntil() != null && d.getDeferredUntil().isAfter(HisClock.today())) throw ApiException.conflict("This donor may come again on " + Dates.day(d.getDeferredUntil()) + ": " + d.getDeferReason());

        if (!bool(body, "asked")) throw ApiException.badRequest("Ask the donor every question first");

        BloodDonation x = new BloodDonation();
        mapper.apply(x, body, "donationNumber", "donor", "status", "forPatient", "checkedAt", "checkedBy", "answers", "refuseReason", "volume", "takenAt", "takenBy", "cellGroup", "serumGroup", "antibodies",
                "hiv", "hepatitisB", "hepatitisC", "syphilis", "malaria", "testedAt", "testedBy", "releasedAt", "releasedBy", "rejectReason");
        measured(x.getWeight(), 25, 250, "The weight");
        measured(x.getHaemoglobin(), 3, 25, "The haemoglobin");
        measured(x.getSystolic(), 50, 260, "The upper blood pressure");
        measured(x.getDiastolic(), 30, 160, "The lower blood pressure");
        measured(x.getPulse(), 30, 220, "The pulse");
        measured(x.getTemperature(), 34, 42, "The temperature");
        x.setKind("REPLACEMENT".equals(str(body, "kind")) ? "REPLACEMENT" : "VOLUNTARY");
        if (id(body, "patientId") != null) x.setForPatient(patients.findById(id(body, "patientId")).orElseThrow(() -> ApiException.notFound("Patient")));
        x.setAnswers(BloodRules.questionsFor(d, lastTaken(before) == null, HisClock.today()).stream().map(BloodRules.Question::key).filter(texts(body, "answers")::contains).toList());
        x.setDonor(d);
        x.setCheckedAt(HisClock.now());
        x.setCheckedBy(perm.currentName());

        BloodRules.Verdict v = BloodRules.judge(d, lastTaken(before), x, HisClock.today());
        x.setDonationNumber(Numbers.temporary());
        if (!v.fit()) {
            String why = String.join("; ", v.reasons());
            x.setStatus(Status.REFUSED);
            x.setRefuseReason(why.length() > 500 ? why.substring(0, 500) : why);
            if (v.never() || v.from() != null) {
                d.setExcluded(v.never());
                d.setDeferredUntil(v.from());
                d.setDeferReason(why.length() > 300 ? why.substring(0, 300) : why);
            }
        }
        donations.save(x);
        x.setDonationNumber(Numbers.of("DN", x.getId()));
        activity.log(LOG, donorId, v.fit() ? "Checked: may give blood" : "Checked: not today", x.getRefuseReason());
        return x;
    }

    /** The bag is full. The units made of it wait in quarantine for the tests. */
    public BloodDonation take(Long id, Map<String, Object> body) {
        BloodDonation x = at(id, Status.CHECKED);
        if (!bool(body, "consent")) throw ApiException.badRequest("The donor has to sign the consent first");
        int volume = "450".equals(str(body, "volume")) ? 450 : 350;
        if (volume == 450 && x.getWeight() < BloodRules.WEIGHT_FOR_LARGE_BAG) throw ApiException.badRequest("The large bag is only for donors of 55 kg and more");
        List<BloodRules.Component> parts = texts(body, "components").stream().map(BloodRules.Component::of).distinct().sorted().toList();
        if (parts.isEmpty()) throw ApiException.badRequest("Choose what is made of the bag");
        if (parts.contains(BloodRules.Component.WHOLE_BLOOD) && parts.size() > 1) throw ApiException.badRequest("Whole blood stays in one bag. Nothing else can be made of it.");
        if (parts.contains(BloodRules.Component.PLASMA) && parts.contains(BloodRules.Component.CRYO)) throw ApiException.badRequest("Cryoprecipitate is made of the plasma. Choose one of the two.");
        x.setStatus(Status.TAKEN);
        x.setVolume(volume);
        x.setTakenAt(HisClock.now());
        x.setTakenBy(perm.currentName());
        x.setDonorReaction(str(body, "donorReaction"));
        int n = 0;
        for (BloodRules.Component c : parts) {
            BloodUnit u = new BloodUnit();
            u.setUnitNumber(x.getDonationNumber() + "-" + ++n);
            u.setDonation(x);
            u.setComponent(c.name());
            u.setBloodGroup(Boolean.TRUE.equals(x.getDonor().getGroupTested()) ? x.getDonor().getBloodGroup() : null);
            u.setVolume(switch (c) { case WHOLE_BLOOD -> volume; case RED_CELLS -> volume == 450 ? 300 : 250; case PLASMA -> volume == 450 ? 220 : 180; case PLATELETS -> 60; case CRYO -> 20; });
            u.setCollectedAt(x.getTakenAt());
            u.setExpiresAt(x.getTakenAt().toLocalDate().plusDays(c.days).atTime(23, 59));
            u.setStoredIn(str(body, "storedIn"));
            units.save(u);
        }
        activity.log(LOG, x.getDonor().getId(), "Gave " + volume + " mL", parts.stream().map(c -> c.label).collect(Collectors.joining(", ")) + ". Consent signed." + (x.getDonorReaction() != null ? " " + x.getDonorReaction() : ""));
        return x;
    }

    /** The visit ends without a bag: the donor went home, or no vein was found. */
    public void giveUp(Long id, String reason) {
        BloodDonation x = at(id, Status.CHECKED);
        x.setStatus(Status.REFUSED);
        x.setRefuseReason(reason);
        activity.log(LOG, x.getDonor().getId(), "No blood taken", reason);
    }

    /** One positive test, and the bag and the donor are out for good. */
    public BloodDonation test(Long id, Map<String, Object> body) {
        BloodDonation x = find(donations.findById(id), "Donation");
        if (x.getStatus() != Status.TAKEN && x.getStatus() != Status.TESTED) throw ApiException.conflict("The tests of this bag are finished");
        String cells = group(body, "cellGroup", "The group on the cells"), serum = group(body, "serumGroup", "The group in the serum");
        if (!cells.equals(serum)) throw ApiException.conflict("The cells say " + cells + ", the serum says " + serum + ". Repeat both tests with a new sample of the bag.");
        BloodDonor d = x.getDonor();
        if (Boolean.TRUE.equals(d.getGroupTested()) && !cells.equals(d.getBloodGroup())) throw ApiException.conflict(name(d) + " was tested as " + d.getBloodGroup() + " before. Repeat the test: two bags may have been mixed up.");
        x.setCellGroup(cells);
        x.setSerumGroup(serum);
        x.setAntibodies(result(body, "antibodies", "the antibody screen"));
        x.setHiv(result(body, "hiv", "HIV"));
        x.setHepatitisB(result(body, "hepatitisB", "hepatitis B"));
        x.setHepatitisC(result(body, "hepatitisC", "hepatitis C"));
        x.setSyphilis(result(body, "syphilis", "syphilis"));
        x.setMalaria(result(body, "malaria", "malaria"));
        x.setTestedAt(HisClock.now());
        x.setTestedBy(perm.currentName());
        d.setBloodGroup(cells);
        d.setGroupTested(true);
        List<BloodUnit> bag = units.findByDonationIdOrderByIdAsc(id);
        bag.forEach(u -> u.setBloodGroup(cells));
        if (!x.isInfected()) {
            x.setStatus(Status.TESTED);
            activity.log(LOG, d.getId(), "Tests finished", "Group " + cells + ", no infection found" + ("POSITIVE".equals(x.getAntibodies()) ? ", antibodies found" : ""));
            return x;
        }
        String found = TESTS.entrySet().stream().filter(t -> "POSITIVE".equals(resultOf(x, t.getKey()))).map(Map.Entry::getValue).collect(Collectors.joining(", "));
        boolean never = !"malaria".equals(found);
        x.setStatus(Status.REJECTED);
        x.setRejectReason("Positive: " + found);
        bag.forEach(u -> discard(u, "Test of the donor was positive"));
        d.setExcluded(never);
        d.setDeferredUntil(never ? null : HisClock.today().plusDays(90));
        d.setDeferReason("Positive test: " + found);
        activity.log(LOG, d.getId(), "Test positive, bag thrown away", found + ". The donor must be told in person and sent to a doctor.");
        return x;
    }

    /** A second person compares the results, then the units may be used. */
    public BloodDonation release(Long id, boolean sure) {
        BloodDonation x = at(id, Status.TESTED);
        if (perm.currentName().equals(x.getTestedBy()) && !sure) throw ApiException.question("self", "You entered these results yourself. A second person should compare them with the print-out of the analyser.", Map.of());
        x.setStatus(Status.RELEASED);
        x.setReleasedAt(HisClock.now());
        x.setReleasedBy(perm.currentName());
        for (BloodUnit u : units.findByDonationIdOrderByIdAsc(id)) {
            if (u.getStatus() != BloodUnit.Status.QUARANTINE) continue;
            // The antibodies of the donor are in the plasma and would attack the cells of the patient
            if ("POSITIVE".equals(x.getAntibodies()) && !"RED_CELLS".equals(u.getComponent())) discard(u, "The donor has antibodies");
            else u.setStatus(BloodUnit.Status.AVAILABLE);
        }
        activity.log(LOG, x.getDonor().getId(), "Bag released", x.getDonationNumber());
        return x;
    }

    /** The bag leaks, is not full or stood in the warm. */
    public BloodDonation reject(Long id, String reason) {
        BloodDonation x = find(donations.findById(id), "Donation");
        if (x.getStatus() != Status.TAKEN && x.getStatus() != Status.TESTED) throw ApiException.conflict("Only a bag in quarantine can be rejected as a whole");
        x.setStatus(Status.REJECTED);
        x.setRejectReason(reason);
        units.findByDonationIdOrderByIdAsc(id).stream().filter(u -> u.getStatus() == BloodUnit.Status.QUARANTINE).forEach(u -> discard(u, reason));
        activity.log(LOG, x.getDonor().getId(), "Bag thrown away", reason);
        return x;
    }

    /** What is not finished yet, whatever its age, and everything of the period. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> donations(LocalDate from, LocalDate to) {
        LocalDateTime start = from.atStartOfDay(), end = to.plusDays(1).atStartOfDay();
        return donations.findAllByOrderByCheckedAtDescIdDesc().stream()
                .filter(x -> Set.of(Status.CHECKED, Status.TAKEN, Status.TESTED).contains(x.getStatus()) || !x.getCheckedAt().isBefore(start) && x.getCheckedAt().isBefore(end)).map(this::withUnits).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> donation(Long id) { return withUnits(find(donations.findById(id), "Donation")); }

    private Map<String, Object> withUnits(BloodDonation x) { return Map.of("donation", x, "units", units.findByDonationIdOrderByIdAsc(x.getId())); }

    // ── Helpers ───────────────────────────────────────────────────────────────

    void discard(BloodUnit u, String reason) {
        u.setStatus(BloodUnit.Status.DISCARDED);
        u.setDiscardedAt(HisClock.now());
        u.setDiscardedBy(perm.currentName());
        u.setDiscardReason(reason.length() > 200 ? reason.substring(0, 200) : reason);
    }

    public static String name(BloodDonor d) { return d.getLastName() == null ? d.getFirstName() : d.getFirstName() + " " + d.getLastName(); }

    private BloodDonor find(Long id) { return find(donors.findById(id), "Donor"); }

    private static <T> T find(Optional<T> found, String what) { return found.orElseThrow(() -> ApiException.notFound(what)); }

    private BloodDonation at(Long id, Status status) {
        BloodDonation x = find(donations.findById(id), "Donation");
        if (x.getStatus() != status) throw ApiException.conflict("Somebody else has done this step already");
        return x;
    }

    private static String resultOf(BloodDonation x, String test) {
        return switch (test) { case "hiv" -> x.getHiv(); case "hepatitisB" -> x.getHepatitisB(); case "hepatitisC" -> x.getHepatitisC(); case "syphilis" -> x.getSyphilis(); default -> x.getMalaria(); };
    }

    private static String result(Map<String, Object> body, String key, String test) {
        String value = str(body, key);
        if (!Set.of("NEGATIVE", "POSITIVE").contains(String.valueOf(value))) throw ApiException.badRequest("Enter the result of " + test);
        return value;
    }

    static String group(Map<String, Object> body, String key, String what) {
        String group = required(body, key, what);
        if (!BloodGroups.known(group)) throw ApiException.badRequest("There is no such blood group");
        return group;
    }

    static List<String> texts(Map<String, Object> body, String key) { return body.get(key) instanceof List<?> list ? list.stream().filter(Objects::nonNull).map(Object::toString).toList() : List.of(); }

    private static void measured(Number value, double least, double most, String what) {
        if (value == null) throw ApiException.badRequest(what + " is required");
        if (value.doubleValue() < least || value.doubleValue() > most) throw ApiException.badRequest(what + " cannot be " + value);
    }

    private static LocalDate day(String text) {
        try { return LocalDate.parse(text); } catch (DateTimeParseException e) { throw ApiException.badRequest("Enter a date"); }
    }

    private static String digits(String phone) {
        String d = phone == null ? "" : phone.replaceAll("\\D", "");
        return d.length() > 10 ? d.substring(d.length() - 10) : d;
    }
}
