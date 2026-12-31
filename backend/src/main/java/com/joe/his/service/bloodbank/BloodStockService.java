package com.joe.his.service.bloodbank;

import com.joe.his.entity.bloodbank.*;
import com.joe.his.entity.bloodbank.BloodUnit.Status;
import com.joe.his.repository.bloodbank.*;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.ActivityService;
import com.joe.his.service.HospitalRules;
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

import static com.joe.his.util.BodyMapper.*;

/** The fridge: what is there, for whom it is kept, how long it is good. */
@Service
@RequiredArgsConstructor
@Transactional
public class BloodStockService {

    public static final String LOG = "BLOOD_UNIT";
    private static final Set<Status> IN_BANK = EnumSet.of(Status.QUARANTINE, Status.AVAILABLE, Status.RESERVED);
    /** So many days before the end a unit is worth a look. Platelets live only 5 days. */
    public static final int SOON = 5, SOON_PLATELETS = 1;

    private final BloodUnitRepository units;
    private final BloodMatchRepository matches;
    private final BloodDonorService donors;
    private final HospitalRules rules;
    private final ActivityService activity;
    private final Locks locks;
    private final PermissionGuard perm;

    /** Units kept for a patient whose time is over go back to the others. Runs whenever somebody opens the page. */
    public void freeOld() {
        for (BloodMatch m : matches.findByStatusAndReservedUntilBeforeOrderByIdAsc(BloodMatch.Status.RESERVED, HisClock.now())) {
            locks.patient(m.getRequest().getPatient().getId(), m);
            if (m.getStatus() == BloodMatch.Status.RESERVED) free(m, "The time was over");
        }
    }

    void free(BloodMatch m, String why) {
        BloodUnit u = locks.blood(m.getUnit());
        m.setStatus(BloodMatch.Status.FREED);
        m.setNote(why);
        if (u.getStatus() == Status.RESERVED) u.setStatus(Status.AVAILABLE);
        activity.log(LOG, u.getId(), "Free again", why);
    }

    /** How much there is of each group. Every unit by itself only for the blood bank. */
    @Transactional(readOnly = true)
    public Map<String, Object> stock() {
        LocalDateTime now = HisClock.now();
        List<BloodUnit> all = units.findByStatusInOrderByExpiresAtAscIdAsc(IN_BANK), good = all.stream().filter(u -> u.getExpiresAt().isAfter(now)).toList();
        Map<String, Integer> least = rules.get().getBloodMinimum();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("groups", BloodGroups.ALL.stream().map(g -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("group", g);
            for (BloodRules.Component c : BloodRules.Component.values()) row.put(c.name(), count(good, g, c, Status.AVAILABLE));
            row.put("reserved", good.stream().filter(u -> g.equals(u.getBloodGroup()) && u.getStatus() == Status.RESERVED).count());
            row.put("minimum", least.getOrDefault(g, 0));
            row.put("low", count(good, g, BloodRules.Component.RED_CELLS, Status.AVAILABLE) + count(good, g, BloodRules.Component.WHOLE_BLOOD, Status.AVAILABLE) < least.getOrDefault(g, 0));
            return row;
        }).toList());
        out.put("quarantine", all.stream().filter(u -> u.getStatus() == Status.QUARANTINE).count());
        out.put("expiring", good.stream().filter(BloodStockService::soon).count());
        out.put("expired", all.size() - good.size());
        if (!perm.has("BLOODBANK_EDIT")) return out;
        Map<Long, BloodMatch> kept = all.stream().filter(u -> u.getStatus() == Status.RESERVED).flatMap(u -> matches.findByUnitIdOrderByIdDesc(u.getId()).stream().filter(m -> m.getStatus() == BloodMatch.Status.RESERVED).limit(1)).collect(Collectors.toMap(m -> m.getUnit().getId(), m -> m));
        out.put("units", all.stream().map(u -> row(u, kept.get(u.getId()))).toList());
        return out;
    }

    private static long count(List<BloodUnit> list, String group, BloodRules.Component c, Status status) {
        return list.stream().filter(u -> group.equals(u.getBloodGroup()) && c.name().equals(u.getComponent()) && u.getStatus() == status).count();
    }

    private static boolean soon(BloodUnit u) { return u.getExpiresAt().isBefore(HisClock.now().plusDays("PLATELETS".equals(u.getComponent()) ? SOON_PLATELETS : SOON)); }

    private static Map<String, Object> row(BloodUnit u, BloodMatch kept) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("unit", u);
        out.put("expired", !u.getExpiresAt().isAfter(HisClock.now()));
        out.put("soon", soon(u));
        if (kept != null) {
            out.put("keptFor", People.name(kept.getRequest().getPatient()));
            out.put("keptUntil", kept.getReservedUntil());
            out.put("requestId", kept.getRequest().getId());
        }
        return out;
    }

    /** The groups that are below their minimum, for the home page. */
    @Transactional(readOnly = true)
    public List<String> low() {
        List<BloodUnit> good = units.findByStatusInOrderByExpiresAtAscIdAsc(Set.of(Status.AVAILABLE)).stream().filter(u -> u.getExpiresAt().isAfter(HisClock.now())).toList();
        // A hospital that has never stored a unit does not run a blood bank
        if (units.count() == 0) return List.of();
        return rules.get().getBloodMinimum().entrySet().stream().filter(m -> good.stream().filter(u -> m.getKey().equals(u.getBloodGroup()) && Set.of("RED_CELLS", "WHOLE_BLOOD").contains(u.getComponent())).count() < m.getValue()).map(Map.Entry::getKey).toList();
    }

    /** Units that end soon or have ended, for the home page. */
    @Transactional(readOnly = true)
    public List<BloodUnit> ending() { return units.findByStatusInOrderByExpiresAtAscIdAsc(IN_BANK).stream().filter(BloodStockService::soon).toList(); }

    /** From the donor to the patient: everything that happened to one bag. */
    @Transactional(readOnly = true)
    public Map<String, Object> unit(Long id) {
        BloodUnit u = find(id);
        Map<String, Object> out = row(u, null);
        BloodDonation from = u.getDonation();
        if (from != null) {
            out.put("donationId", from.getId());
            out.put("donationNumber", from.getDonationNumber());
            out.put("donorId", from.getDonor().getId());
            out.put("donor", BloodDonorService.name(from.getDonor()));
        }
        out.put("matches", matches.findByUnitIdOrderByIdDesc(id).stream().map(BloodStockService::use).toList());
        out.put("timeline", activity.timeline(LOG, id));
        return out;
    }

    /** One line of the register: which patient got which unit. */
    static Map<String, Object> use(BloodMatch m) {
        BloodRequest r = m.getRequest();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("match", m);
        out.put("requestId", r.getId());
        out.put("requestNumber", r.getRequestNumber());
        out.put("patientId", r.getPatient().getId());
        out.put("patient", People.name(r.getPatient()));
        out.put("mrn", r.getPatient().getMrn());
        out.put("patientGroup", r.getBloodGroup());
        return out;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> register(LocalDate from, LocalDate to) {
        return matches.findByIssuedAtBetweenOrderByIssuedAtDescIdDesc(from.atStartOfDay(), to.plusDays(1).atStartOfDay()).stream().map(BloodStockService::use).toList();
    }

    @Transactional(readOnly = true)
    public List<BloodUnit> discarded(LocalDate from, LocalDate to) { return units.findByDiscardedAtBetweenOrderByDiscardedAtDescIdDesc(from.atStartOfDay(), to.plusDays(1).atStartOfDay()); }

    /** A unit that another blood bank tested and sent. */
    public BloodUnit receive(Map<String, Object> body) {
        BloodRules.Component c = BloodRules.Component.of(str(body, "component"));
        String number = required(body, "unitNumber", "The number on the bag");
        units.findByUnitNumberIgnoreCase(number).ifPresent(u -> { throw ApiException.conflict("There is a unit with the number " + number + " already"); });
        BloodUnit u = new BloodUnit();
        u.setUnitNumber(number);
        u.setComponent(c.name());
        u.setBloodGroup(BloodDonorService.group(body, "bloodGroup", "The blood group"));
        u.setSource(required(body, "source", "The other blood bank"));
        u.setStoredIn(str(body, "storedIn"));
        u.setExpiresAt(day(required(body, "expiresOn", "The last day on the bag")).atTime(23, 59));
        LocalDate collected = str(body, "collectedOn") != null ? day(str(body, "collectedOn")) : HisClock.today();
        if (collected.isAfter(HisClock.today())) throw ApiException.badRequest("The donation cannot lie in the future");
        u.setCollectedAt(collected.atTime(12, 0));
        if (!u.getExpiresAt().isAfter(HisClock.now())) throw ApiException.badRequest("This unit has expired. Do not accept it.");
        if (u.getExpiresAt().isAfter(u.getCollectedAt().plusDays(c.days + 1L))) throw ApiException.badRequest("Check the dates: " + c.label + " keeps for at most " + c.days + " days");
        try { u.setVolume(str(body, "volume") == null ? null : Integer.valueOf(str(body, "volume"))); } catch (NumberFormatException e) { throw ApiException.badRequest("Enter the volume as a number"); }
        if (!bool(body, "tested")) throw ApiException.badRequest("Confirm that the other bank tested the unit");
        u.setStatus(Status.AVAILABLE);
        units.save(u);
        activity.log(LOG, u.getId(), "Received", u.getSource());
        return u;
    }

    public void discard(Long id, String reason) {
        BloodUnit u = locks.blood(find(id));
        if (u.getStatus() == Status.RESERVED) throw ApiException.conflict("This unit is kept for a patient. Free it in the request first.");
        if (!IN_BANK.contains(u.getStatus())) throw ApiException.conflict("This unit is not in the blood bank any more");
        donors.discard(u, reason);
        activity.log(LOG, id, "Thrown away", reason);
    }

    /** Everything whose time is over, in one step. @return how many units */
    public int discardExpired() {
        List<BloodUnit> old = units.findByStatusInOrderByExpiresAtAscIdAsc(EnumSet.of(Status.QUARANTINE, Status.AVAILABLE)).stream().filter(u -> !u.getExpiresAt().isAfter(HisClock.now())).toList();
        for (BloodUnit u : old) {
            locks.blood(u);
            if (u.getStatus() != Status.QUARANTINE && u.getStatus() != Status.AVAILABLE) continue;
            donors.discard(u, "Expired");
            activity.log(LOG, u.getId(), "Thrown away", "Expired");
        }
        return old.size();
    }

    public void store(Long id, String place) {
        BloodUnit u = locks.blood(find(id));
        u.setStoredIn(place);
        activity.log(LOG, id, "Moved", place);
    }

    BloodUnit find(Long id) { return units.findById(id).orElseThrow(() -> ApiException.notFound("Unit")); }

    private static LocalDate day(String text) {
        try { return LocalDate.parse(text); } catch (DateTimeParseException e) { throw ApiException.badRequest("Enter a date"); }
    }
}
