package com.joe.his.service.bloodbank;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.bloodbank.*;
import com.joe.his.entity.bloodbank.BloodMatch.Status;
import com.joe.his.entity.emergency.EmergencyVisit;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.user.AppUser.Role;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.DoctorRepository;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.bloodbank.*;
import com.joe.his.repository.emergency.EmergencyVisitRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.*;
import com.joe.his.service.bloodbank.BloodRules.Component;
import com.joe.his.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.function.Predicate;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.joe.his.util.BodyMapper.*;

/** Blood for a patient: request → sample → group → cross-match → out of the bank → transfusion. */
@Service
@RequiredArgsConstructor
@Transactional
public class BloodRequestService {

    public static final String LOG = "BLOOD";
    private static final Set<Status> OUT = EnumSet.of(Status.ISSUED, Status.RUNNING, Status.GIVEN);
    private static final Set<String> REACTIONS = Set.of("FEVER", "ALLERGY", "HAEMOLYSIS", "OVERLOAD", "LUNG", "BACTERIA", "OTHER");
    private static final int CHILDBEARING = 50;

    private final BloodRequestRepository requests;
    private final BloodMatchRepository matches;
    private final BloodReadingRepository readings;
    private final BloodUnitRepository units;
    private final BloodStockService stock;
    private final BloodDonorService donors;
    private final PatientRepository patients;
    private final DoctorRepository doctors;
    private final AdmissionRepository admissions;
    private final EmergencyVisitRepository emergencies;
    private final HospitalRules rules;
    private final Locks locks;
    private final ActivityService activity;
    private final NotificationService notifications;
    private final PermissionGuard perm;
    private final BodyMapper mapper;

    // ── Request ───────────────────────────────────────────────────────────────

    public BloodRequest request(Map<String, Object> body) {
        Patient p = patients.findById(Optional.ofNullable(id(body, "patientId")).orElseThrow(() -> ApiException.badRequest("Choose the patient"))).orElseThrow(() -> ApiException.notFound("Patient"));
        locks.patient(p.getId());
        if ("DECEASED".equals(p.getStatus())) throw ApiException.conflict(People.name(p) + " is recorded as deceased");
        Component c = Component.of(str(body, "component"));
        String urgency = Optional.ofNullable(str(body, "urgency")).orElse("ROUTINE");
        if (!Set.of("ROUTINE", "URGENT", "EMERGENCY").contains(urgency)) throw ApiException.badRequest("Choose how urgent it is");
        required(body, "indication", "The reason");
        BloodRequest r = new BloodRequest();
        mapper.apply(r, only(body, "units", "indication", "haemoglobin", "platelets", "earlier", "special", "consentBy", "place"));
        if (r.getUnits() == null || r.getUnits() < 1 || r.getUnits() > 20) throw ApiException.badRequest("Ask for 1 to 20 units");
        r.setNeededAt("EMERGENCY".equals(urgency) ? HisClock.now() : time(body, "neededAt", HisClock.now().plusHours("URGENT".equals(urgency) ? 1 : 24)));
        if (r.getNeededAt().isBefore(HisClock.now().minusMinutes(5))) throw ApiException.badRequest("The time when it is needed lies in the past");
        if (!bool(body, "sure")) requests.findByPatientIdOrderByRequestedAtDescIdDesc(p.getId()).stream().filter(x -> x.getStatus() == BloodRequest.Status.OPEN && x.getComponent().equals(c.name())).findFirst().ifPresent(x -> {
            throw ApiException.question("twice", People.name(p) + " has an open request for " + x.getUnits() + (x.getUnits() == 1 ? " unit" : " units") + " of " + c.label + " already.", Map.of("requestId", x.getId()));
        });
        r.setPatient(p);
        r.setComponent(c.name());
        r.setUrgency(urgency);
        r.setDoctor(id(body, "doctorId") != null ? doctors.findById(id(body, "doctorId")).orElseThrow(() -> ApiException.notFound("Doctor")) : perm.currentDoctor().orElse(null));
        r.setAdmission(admissions.findByPatientIdOrderById(p.getId()).stream().filter(Admission::isInHouse).findFirst().orElse(null));
        if (r.getAdmission() == null) emergencies.findByPatientIdOrderByArrivedAtDescIdDesc(p.getId()).stream().filter(v -> v.getStatus() != EmergencyVisit.Status.CLOSED).findFirst().ifPresent(v -> {
            r.setEmergencyVisitId(v.getId());
            if (r.getPlace() == null) r.setPlace("Emergency" + (v.getPlace() != null ? ", " + v.getPlace() : ""));
        });
        r.setRequestedAt(HisClock.now());
        r.setRequestedBy(perm.currentName());
        r.setRequestNumber(Numbers.temporary());
        requests.save(r);
        r.setRequestNumber(Numbers.of("BR", r.getId()));
        activity.log(LOG, r.getId(), "Requested", what(r) + ": " + r.getIndication());
        notifications.notifyRoles("BLOODBANK", "BLOOD_REQUEST", ("EMERGENCY".equals(urgency) ? "At once: " : "URGENT".equals(urgency) ? "Urgent: " : "") + what(r) + " for " + People.name(p) + place(r), r.getId(), Role.LAB_TECHNICIAN);
        return r;
    }

    private static String what(BloodRequest r) { return r.getUnits() + (r.getUnits() == 1 ? " unit " : " units ") + Component.of(r.getComponent()).label; }

    private static String place(BloodRequest r) {
        Admission a = r.getAdmission();
        return (r.getPlace() != null ? ", " + r.getPlace() : "") + (a != null && a.getBed() != null ? ", " + a.getBed().getBedNumber() : "");
    }

    /** The patient of the emergency department got a bed. */
    public void follow(Admission a) {
        openOf(a.getPatient()).filter(r -> r.getAdmission() == null).forEach(r -> {
            r.setAdmission(a);
            r.setPlace(null);
            activity.log(LOG, r.getId(), "The patient is in the ward now", (a.getWard() != null ? a.getWard().getWardName() : "No ward") + (a.getBed() != null ? ", bed " + a.getBed().getBedNumber() : ""));
        });
    }

    /** The unknown person has a name now. Under another number, the tube and the labels of the bags are no good any more. */
    public void identified(Patient before, String name, Patient now) {
        boolean moves = !before.getId().equals(now.getId());
        openOf(before).forEach(r -> {
            activity.log(LOG, r.getId(), "The patient has a name now", name + " is " + People.name(now) + ", " + People.number(now) + (moves ? ", before: " + People.number(before) : ""));
            if (!moves) return;
            of(r.getId()).stream().filter(m -> m.getStatus() == Status.RESERVED).forEach(m -> stock.free(m, "The label carries the old number of the patient"));
            if (r.getSampleReceivedAt() == null) return;
            forgetSample(r);
            activity.log(LOG, r.getId(), "New sample needed", "The tube carries the old number of the patient");
            notifications.notifyRoles("BLOODBANK", "BLOOD_REQUEST", "New sample needed: " + name + " is " + People.name(now) + place(r), r.getId(), Role.LAB_TECHNICIAN);
        });
        if (moves) requests.findByPatientIdOrderByRequestedAtDescIdDesc(before.getId()).forEach(r -> r.setPatient(now));
    }

    private Stream<BloodRequest> openOf(Patient p) { return requests.findByPatientIdOrderByRequestedAtDescIdDesc(p.getId()).stream().filter(r -> r.getStatus() == BloodRequest.Status.OPEN); }

    private static void forgetSample(BloodRequest r) {
        r.setSampleTakenBy(null);
        r.setSampleTakenAt(null);
        r.setSampleReceivedAt(null);
        r.setSampleReceivedBy(null);
        forgetGroup(r);
    }

    private static void forgetGroup(BloodRequest r) {
        r.setCellGroup(null);
        r.setSerumGroup(null);
        r.setBloodGroup(null);
        r.setAntibodies(null);
        r.setAntibodyNote(null);
        r.setGroupedAt(null);
        r.setGroupedBy(null);
    }

    /** What is still kept for the patient goes back into the stock. */
    public void close(Long id, String reason) {
        BloodRequest r = open(id);
        List<BloodMatch> own = of(id);
        if (own.stream().anyMatch(BloodRequestService::inWard)) throw ApiException.conflict("A unit of this request is in the ward. Give it or send it back first.");
        end(r, own, "The request was closed", reason);
    }

    private void end(BloodRequest r, List<BloodMatch> own, String why, String reason) {
        own.stream().filter(m -> m.getStatus() == Status.RESERVED).forEach(m -> stock.free(m, why));
        boolean given = own.stream().anyMatch(m -> m.getStatus() == Status.GIVEN);
        r.setStatus(given ? BloodRequest.Status.DONE : BloodRequest.Status.CANCELLED);
        r.setClosedAt(HisClock.now());
        r.setCloseReason(reason);
        activity.log(LOG, r.getId(), given ? "Closed, no more blood needed" : "Cancelled", reason);
    }

    /**
     * The patient has left the hospital or has died: nothing more is prepared, and what is kept becomes free for others.
     * A unit that is in the ward has to be finished or brought back first, so this request stays open.
     * @param mine which requests belong to the visit that ends
     */
    public void left(Patient p, Predicate<BloodRequest> mine, String why) {
        openOf(p).filter(mine).toList().forEach(r -> {
            List<BloodMatch> own = of(r.getId());
            if (own.stream().anyMatch(BloodRequestService::inWard)) activity.log(LOG, r.getId(), why, "A unit is still in the ward");
            else end(r, own, why, why);
        });
    }

    /** True while a unit is on its way to this patient or runs. */
    public boolean atBed(Patient p) { return openOf(p).anyMatch(r -> of(r.getId()).stream().anyMatch(BloodRequestService::inWard)); }

    private static boolean inWard(BloodMatch m) { return m.getStatus() == Status.ISSUED || m.getStatus() == Status.RUNNING; }

    // ── Sample and group ──────────────────────────────────────────────────────

    /** The tube of the patient reaches the blood bank. A mixed-up tube is the most dangerous mistake here. */
    public void sample(Long id, Map<String, Object> body) {
        BloodRequest r = open(id);
        if (!bool(body, "labelChecked")) throw ApiException.badRequest("Compare the name and the MRN on the tube with the request. Without both, ask for a new sample.");
        r.setSampleTakenBy(required(body, "takenBy", "Who took the sample"));
        LocalDateTime at = time(body, "takenAt", HisClock.now());
        if (at.isAfter(HisClock.now().plusMinutes(5))) throw ApiException.badRequest("The sample cannot be from the future");
        if (at.isBefore(HisClock.now().minusHours(hours()))) throw ApiException.badRequest("The sample is older than " + hours() + " hours. Ask for a new one.");
        r.setSampleTakenAt(at);
        r.setSampleReceivedAt(HisClock.now());
        r.setSampleReceivedBy(perm.currentName());
        forgetGroup(r);
        activity.log(LOG, id, "Sample received", "Taken by " + r.getSampleTakenBy());
    }

    public void group(Long id, Map<String, Object> body) {
        BloodRequest r = open(id);
        if (r.getSampleReceivedAt() == null) throw ApiException.conflict("There is no sample yet");
        String cells = BloodDonorService.group(body, "cellGroup", "The group on the cells"), serum = BloodDonorService.group(body, "serumGroup", "The group in the serum");
        if (!cells.equals(serum)) throw ApiException.conflict("The cells say " + cells + ", the serum says " + serum + ". Repeat both tests.");
        String antibodies = str(body, "antibodies");
        if (!Set.of("NEGATIVE", "POSITIVE").contains(String.valueOf(antibodies))) throw ApiException.badRequest("Enter the result of the antibody screen");
        String note = "POSITIVE".equals(antibodies) ? required(body, "antibodyNote", "Which antibody it is, or what is done to find out") : null;
        Map<String, Object> known = known(r);
        if (known != null && !cells.equals(known.get("group")) && !bool(body, "sure"))
            throw ApiException.question("group", (known.containsKey("at") ? "This blood bank found " : "The record of the patient says ") + known.get("group") + ", this sample says " + cells + ". The tube may be from somebody else. Take a new sample.", Map.of());
        r.setCellGroup(cells);
        r.setSerumGroup(serum);
        r.setBloodGroup(cells);
        r.setAntibodies(antibodies);
        r.setAntibodyNote(note);
        r.setGroupedAt(HisClock.now());
        r.setGroupedBy(perm.currentName());
        if (!cells.equals(r.getPatient().getBloodGroup())) {
            r.getPatient().setBloodGroup(cells);
            patients.save(r.getPatient());
        }
        activity.log(LOG, id, "Group found", cells + ("POSITIVE".equals(antibodies) ? ", antibodies: " + note : ", no antibodies"));
    }

    /** The group that is known of this patient: from an earlier sample here, or as written in the record. */
    private Map<String, Object> known(BloodRequest r) {
        return requests.findByPatientIdOrderByRequestedAtDescIdDesc(r.getPatient().getId()).stream().filter(x -> !x.getId().equals(r.getId()) && x.getBloodGroup() != null).findFirst()
                .map(x -> Map.<String, Object>of("group", x.getBloodGroup(), "at", x.getGroupedAt(), "requestNumber", x.getRequestNumber()))
                .orElse(BloodGroups.known(r.getPatient().getBloodGroup()) ? Map.of("group", r.getPatient().getBloodGroup()) : null);
    }

    // ── Cross-match ───────────────────────────────────────────────────────────

    public void match(Long id, Map<String, Object> body) {
        BloodRequest r = open(id);
        Component c = Component.of(r.getComponent());
        if (r.getGroupedAt() == null) throw ApiException.conflict("Find the group of the patient first");
        LocalDateTime until = r.getSampleTakenAt().plusHours(hours()), now = HisClock.now();
        if (until.isBefore(now)) throw ApiException.conflict("The sample is older than " + hours() + " hours. New antibodies can be there by now: ask for a new sample.");
        BloodUnit u = free(id(body, "unitId"), c);
        if (!BloodGroups.fits(c, u.getBloodGroup(), r.getBloodGroup())) throw ApiException.conflict(u.getBloodGroup() + " " + c.label + " does not fit a patient with " + r.getBloodGroup());
        if (missing(r, of(id)) <= 0) throw ApiException.conflict("All units of this request are there already");
        String result = c.hasCells() ? str(body, "result") : "NOT_NEEDED";
        if (!Set.of("COMPATIBLE", "INCOMPATIBLE", "NOT_NEEDED").contains(String.valueOf(result)) || c.hasCells() && "NOT_NEEDED".equals(result)) throw ApiException.badRequest("Enter the result of the cross-match");
        boolean fits = !"INCOMPATIBLE".equals(result);
        BloodMatch m = connect(r, u, fits ? Status.RESERVED : Status.REFUSED, result);
        m.setNote(str(body, "note"));
        if (fits) {
            m.setReservedUntil(until.isBefore(u.getExpiresAt()) ? until : u.getExpiresAt());
            u.setStatus(BloodUnit.Status.RESERVED);
        }
        activity.log(LOG, id, !fits ? "Cross-match: does not fit" : c.hasCells() ? "Cross-match: fits" : "Unit kept for the patient", u.getUnitNumber() + ", " + u.getBloodGroup());
        activity.log(BloodStockService.LOG, u.getId(), fits ? "Kept for a patient" : "Cross-match: does not fit", r.getRequestNumber());
        if (fits && missing(r, of(id)) <= 0)
            notifications.notifyDoctors("BLOODBANK", "BLOOD_READY", what(r) + " for " + People.name(r.getPatient()) + place(r) + (r.getUnits() == 1 ? " is" : " are") + " ready", id, r.getDoctor(), r.getDoctor() == null ? null : r.getDoctor().getDepartment());
    }

    private BloodMatch connect(BloodRequest r, BloodUnit u, Status status, String crossmatch) {
        BloodMatch m = new BloodMatch();
        m.setRequest(r);
        m.setUnit(u);
        m.setStatus(status);
        m.setCrossmatch(crossmatch);
        m.setMatchedAt(HisClock.now());
        m.setMatchedBy(perm.currentName());
        return matches.save(m);
    }

    /** A unit that can be used now, locked until this change is saved. */
    private BloodUnit free(Long unitId, Component c) {
        if (unitId == null) throw ApiException.badRequest("Choose a unit");
        BloodUnit u = locks.blood(stock.find(unitId));
        if (u.getStatus() != BloodUnit.Status.AVAILABLE) throw ApiException.conflict("Unit " + u.getUnitNumber() + " is not free any more");
        if (!u.getExpiresAt().isAfter(HisClock.now())) throw ApiException.conflict("Unit " + u.getUnitNumber() + " has expired");
        if (!c.name().equals(u.getComponent())) throw ApiException.badRequest("This unit is " + Component.of(u.getComponent()).label + ", the request is for " + c.label);
        return u;
    }

    public void free(Long id, Long matchId, String reason) {
        BloodMatch m = at(id, matchId, Status.RESERVED, "This unit is not kept any more");
        stock.free(m, reason);
        activity.log(LOG, id, "Unit not kept any more", m.getUnit().getUnitNumber() + ": " + reason);
    }

    /** The cross-match of a unit that had to go out without one. */
    public void matchLater(Long id, Long matchId, String result) {
        BloodMatch m = one(id, matchId);
        if (!"NOT_DONE".equals(m.getCrossmatch())) throw ApiException.conflict("The cross-match of this unit is done");
        if (!Set.of("COMPATIBLE", "INCOMPATIBLE").contains(String.valueOf(result))) throw ApiException.badRequest("Enter the result of the cross-match");
        BloodRequest r = m.getRequest();
        if (r.getGroupedAt() == null) throw ApiException.conflict("Find the group of the patient first");
        m.setCrossmatch(result);
        m.setMatchedAt(HisClock.now());
        m.setMatchedBy(perm.currentName());
        boolean fits = "COMPATIBLE".equals(result);
        activity.log(LOG, id, fits ? "Cross-match afterwards: fits" : "Cross-match afterwards: does not fit", m.getUnit().getUnitNumber());
        if (!fits) {
            String text = "Stop the blood at once: unit " + m.getUnit().getUnitNumber() + " does not fit " + People.name(r.getPatient()) + place(r);
            notifications.notifyDoctors("BLOODBANK", "BLOOD_STOP", text, id, r.getDoctor(), r.getDoctor() == null ? null : r.getDoctor().getDepartment());
            notifications.notifyRoles("BLOODBANK", "BLOOD_STOP", text, id, Role.NURSE);
        }
    }

    // ── Out of the bank and back ──────────────────────────────────────────────

    public void issue(Long id, Map<String, Object> body) {
        BloodRequest r = open(id);
        List<BloodMatch> chosen = numbers(body, "matchIds").stream().map(m -> one(id, m)).toList();
        if (chosen.isEmpty()) throw ApiException.badRequest("Choose the units");
        String checked = second(body, "checkedBy", "Who compared the unit with the request"), collected = required(body, "collectedBy", "Who takes the blood to the ward");
        for (BloodMatch m : chosen) {
            BloodUnit u = locks.blood(m.getUnit());
            if (m.getStatus() != Status.RESERVED) throw ApiException.conflict("Unit " + u.getUnitNumber() + " is not kept for this patient any more");
            if (m.getReservedUntil().isBefore(HisClock.now()) || !u.getExpiresAt().isAfter(HisClock.now())) throw ApiException.conflict("The time of unit " + u.getUnitNumber() + " is over. Do a new cross-match.");
            out(m, u, checked, collected);
        }
        activity.log(LOG, id, chosen.size() == 1 ? "Unit handed out" : chosen.size() + " units handed out", chosen.stream().map(m -> m.getUnit().getUnitNumber()).collect(Collectors.joining(", ")) + " to " + collected);
    }

    private void out(BloodMatch m, BloodUnit u, String checked, String collected) {
        m.setStatus(Status.ISSUED);
        m.setIssuedAt(HisClock.now());
        m.setIssuedBy(perm.currentName());
        m.setCheckedBy(checked);
        m.setCollectedBy(collected);
        u.setStatus(BloodUnit.Status.ISSUED);
        activity.log(BloodStockService.LOG, u.getId(), "Handed out", People.name(m.getRequest().getPatient()) + ", " + People.number(m.getRequest().getPatient()));
    }

    /** The patient would die before the cross-match is done. A doctor answers for it. */
    public void issueUnmatched(Long id, Map<String, Object> body) {
        BloodRequest r = open(id);
        Component c = Component.of(r.getComponent());
        if (c == Component.WHOLE_BLOOD) throw ApiException.conflict("Without a cross-match only red cells may go out, never whole blood");
        if (!"EMERGENCY".equals(r.getUrgency())) throw ApiException.conflict("Only a request with the urgency \"At once\" can be answered without a cross-match");
        List<Long> chosen = numbers(body, "unitIds");
        if (chosen.isEmpty()) throw ApiException.badRequest("Choose the units");
        if (chosen.size() > missing(r, of(id))) throw ApiException.badRequest("These are more units than the doctor asked for");
        String signed = required(body, "signedBy", "The doctor who answers for it"), checked = second(body, "checkedBy", "Who compared the unit with the request"), collected = required(body, "collectedBy", "Who takes the blood to the ward");
        List<BloodUnit> bags = chosen.stream().map(u -> free(u, c)).toList();
        for (BloodUnit u : bags) if (!fitsUnknown(c, u.getBloodGroup(), r)) throw ApiException.conflict(u.getBloodGroup() + " " + c.label + " may not go to a patient " + (r.getBloodGroup() == null ? "whose group is not known. Take " + (c.hasCells() ? "O-" : "AB") + "." : "with " + r.getBloodGroup()));
        if (r.getBloodGroup() == null && c.hasCells() && bags.stream().anyMatch(u -> "O+".equals(u.getBloodGroup())) && mayHaveChildren(r.getPatient()) && !bool(body, "sure"))
            throw ApiException.question("rhesus", "O+ blood can lead to antibodies that harm a later child. Give it to a girl or a woman below " + CHILDBEARING + " only when there is no O- left.", Map.of());
        for (BloodUnit u : bags) {
            BloodMatch m = connect(r, u, Status.ISSUED, c.hasCells() ? "NOT_DONE" : "NOT_NEEDED");
            m.setSignedBy(signed);
            out(m, u, checked, collected);
        }
        activity.log(LOG, id, "Handed out without a cross-match", bags.stream().map(BloodUnit::getUnitNumber).collect(Collectors.joining(", ")) + ". " + signed + " answers for it.");
    }

    /** Before the group is known only O cells and AB plasma are safe for everybody. */
    static boolean fitsUnknown(Component c, String donor, BloodRequest r) {
        if (r.getBloodGroup() != null) return BloodGroups.fits(c, donor, r.getBloodGroup());
        return c.hasCells() ? donor.startsWith("O") : donor.startsWith("AB");
    }

    private static boolean mayHaveChildren(Patient p) { return !"MALE".equals(p.getGender()) && Period.between(p.getDateOfBirth(), HisClock.today()).getYears() < CHILDBEARING; }

    /** Back in time and untouched it can be used for somebody else. Otherwise it is lost. */
    public void giveBack(Long id, Long matchId, Map<String, Object> body) {
        BloodMatch m = at(id, matchId, Status.ISSUED, "Only a unit that was not started can come back");
        String reason = required(body, "reason", "The reason");
        BloodUnit u = locks.blood(m.getUnit());
        long minutes = Duration.between(m.getIssuedAt(), HisClock.now()).toMinutes();
        boolean good = bool(body, "untouched") && minutes <= BloodRules.OUT_OF_FRIDGE_MINUTES;
        m.setStatus(Status.RETURNED);
        m.setReturnedAt(HisClock.now());
        m.setReturnedBy(perm.currentName());
        m.setReturnReason(reason);
        if (good) u.setStatus(BloodUnit.Status.AVAILABLE);
        else donors.discard(u, minutes > BloodRules.OUT_OF_FRIDGE_MINUTES ? "Came back after " + minutes + " minutes" : "Came back opened or warm");
        activity.log(LOG, id, good ? "Unit came back, can be used again" : "Unit came back, thrown away", u.getUnitNumber() + ": " + reason);
        activity.log(BloodStockService.LOG, u.getId(), good ? "Came back, free again" : "Came back, thrown away", reason);
    }

    // ── Transfusion ───────────────────────────────────────────────────────────

    /** Two people compare the bag with the wrist band. The number on the bag has to be scanned or typed. */
    public void start(Long id, Long matchId, Map<String, Object> body) {
        BloodMatch m = at(id, matchId, Status.ISSUED, "This unit cannot be started");
        BloodUnit u = m.getUnit();
        String typed = required(body, "unitNumber", "The number on the bag").trim();
        if (!BloodRules.isBag(typed, u.getUnitNumber())) {
            if (typed.length() < BloodRules.LAST_CHARACTERS) throw ApiException.badRequest("Type at least the last " + BloodRules.LAST_CHARACTERS + " characters of the number on the bag");
            throw ApiException.conflict("Stop. This is not the bag for " + People.name(m.getRequest().getPatient()) + ": it must have the number " + u.getUnitNumber() + ".");
        }
        if (!bool(body, "identityChecked")) throw ApiException.badRequest("Ask the patient for the name and compare the wrist band first");
        String second = second(body, "secondCheck", "The second person at the bed");
        if ("INCOMPATIBLE".equals(m.getCrossmatch())) throw ApiException.conflict("Stop. The cross-match says that this unit does not fit.");
        if (!u.getExpiresAt().isAfter(HisClock.now())) throw ApiException.conflict("This unit has expired. Send it back to the blood bank.");
        long out = Duration.between(m.getIssuedAt(), HisClock.now()).toMinutes();
        if (Component.of(u.getComponent()).hasCells() && out > BloodRules.OUT_OF_FRIDGE_MINUTES && !bool(body, "sure"))
            throw ApiException.question("warm", "The bag left the blood bank " + out + " minutes ago. Start it only when it stayed in a cool box. Otherwise send it back.", Map.of());
        read(m, body, "Before the start");
        m.setStatus(Status.RUNNING);
        m.setStartedAt(HisClock.now());
        m.setStartedBy(perm.currentName());
        m.setSecondCheck(second);
        activity.log(LOG, id, "Transfusion started", u.getUnitNumber() + ", checked with " + second);
    }

    public void reading(Long id, Long matchId, Map<String, Object> body) { read(at(id, matchId, Status.RUNNING, "This transfusion does not run"), body, str(body, "note")); }

    private void read(BloodMatch m, Map<String, Object> body, String note) {
        BloodReading x = mapper.apply(new BloodReading(), only(body, "temperature", "pulse", "systolic", "diastolic", "respiratoryRate", "spo2"));
        if (x.getTemperature() == null || x.getPulse() == null || x.getSystolic() == null) throw ApiException.badRequest("Measure the temperature, the pulse and the blood pressure");
        x.setMatch(m);
        x.setRecordedAt(HisClock.now());
        x.setRecordedBy(perm.currentName());
        x.setNote(note);
        readings.save(x);
    }

    public void finish(Long id, Long matchId, Map<String, Object> body) {
        BloodMatch m = at(id, matchId, Status.RUNNING, "This transfusion does not run");
        end(m, body);
        m.setReaction("NONE");
        activity.log(LOG, id, "Transfusion finished", m.getUnit().getUnitNumber() + ", " + m.getVolumeGiven() + " mL");
        doneWhenAllGiven(m.getRequest());
    }

    /** Something is wrong with the patient: the blood stops, everybody is told, the bag goes back to be examined. */
    public void react(Long id, Long matchId, Map<String, Object> body) {
        BloodMatch m = one(id, matchId);
        if (m.getStatus() != Status.RUNNING && m.getStatus() != Status.GIVEN) throw ApiException.conflict("This unit was not started");
        if (m.getReactionAt() != null) throw ApiException.conflict("The reaction is recorded already");
        String kind = str(body, "reaction");
        if (!REACTIONS.contains(String.valueOf(kind))) throw ApiException.badRequest("Choose what happened");
        required(body, "reactionNote", "What you see");
        if (m.getStatus() == Status.RUNNING) {
            end(m, body);
            m.setStopped(true);
        }
        mapper.apply(m, only(body, "reaction", "reactionNote", "reactionTreatment"));
        m.setReactionAt(HisClock.now());
        BloodRequest r = m.getRequest();
        activity.log(LOG, id, "Transfusion reaction", m.getReactionNote());
        String text = "Transfusion reaction: " + People.name(r.getPatient()) + place(r) + ", unit " + m.getUnit().getUnitNumber() + ". " + m.getReactionNote();
        notifications.notifyDoctors("BLOODBANK", "BLOOD_REACTION", text, id, r.getDoctor(), r.getDoctor() == null ? null : r.getDoctor().getDepartment());
        notifications.notifyRoles("BLOODBANK", "BLOOD_REACTION", text, id, Role.LAB_TECHNICIAN);
        doneWhenAllGiven(r);
    }

    private void end(BloodMatch m, Map<String, Object> body) {
        mapper.apply(m, only(body, "volumeGiven"));
        if (m.getVolumeGiven() == null) m.setVolumeGiven(m.getUnit().getVolume());
        if (m.getVolumeGiven() != null && (m.getVolumeGiven() < 0 || m.getVolumeGiven() > 600)) throw ApiException.badRequest("Check the volume that was given");
        m.setStatus(Status.GIVEN);
        m.setEndedAt(HisClock.now());
        m.setEndedBy(perm.currentName());
        locks.blood(m.getUnit()).setStatus(BloodUnit.Status.TRANSFUSED);
        activity.log(BloodStockService.LOG, m.getUnit().getId(), "Given", People.name(m.getRequest().getPatient()) + ", " + People.number(m.getRequest().getPatient()));
    }

    private void doneWhenAllGiven(BloodRequest r) {
        if (r.getStatus() != BloodRequest.Status.OPEN || of(r.getId()).stream().filter(m -> m.getStatus() == Status.GIVEN).count() < r.getUnits()) return;
        r.setStatus(BloodRequest.Status.DONE);
        r.setClosedAt(HisClock.now());
    }

    /** What the examination of the bag and of a new sample showed. */
    public void finding(Long id, Long matchId, String finding) {
        BloodMatch m = one(id, matchId);
        if (m.getReactionAt() == null) throw ApiException.conflict("There was no reaction to this unit");
        m.setFinding(finding);
        m.setFindingBy(perm.currentName());
        activity.log(LOG, id, "Reaction examined", finding);
    }

    // ── Reading ───────────────────────────────────────────────────────────────

    /** Without dates: everything that is open. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> list(LocalDate from, LocalDate to) {
        return rows(from == null ? requests.findByStatusOrderByNeededAtAscIdAsc(BloodRequest.Status.OPEN) : requests.findByRequestedAtBetweenOrderByRequestedAtDescIdDesc(from.atStartOfDay(), to.plusDays(1).atStartOfDay()));
    }

    /** For the wards: what was asked for one patient, and how far it is. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> ofPatient(Long patientId) { return rows(requests.findByPatientIdOrderByRequestedAtDescIdDesc(patientId)); }

    private List<Map<String, Object>> rows(List<BloodRequest> list) {
        Map<Long, List<BloodMatch>> own = list.isEmpty() ? Map.of() : matches.findByRequestIdInOrderByIdAsc(list.stream().map(BloodRequest::getId).toList()).stream().collect(Collectors.groupingBy(m -> m.getRequest().getId()));
        return list.stream().map(r -> row(r, own.getOrDefault(r.getId(), List.of()))).toList();
    }

    private static Map<String, Object> row(BloodRequest r, List<BloodMatch> own) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("request", r);
        out.put("step", step(r, own));
        out.put("ready", own.stream().filter(m -> m.getStatus() == Status.RESERVED).count());
        out.put("inWard", own.stream().filter(m -> m.getStatus() == Status.ISSUED || m.getStatus() == Status.RUNNING).count());
        out.put("given", own.stream().filter(m -> m.getStatus() == Status.GIVEN).count());
        out.put("late", late(r, own));
        out.put("reaction", own.stream().anyMatch(m -> m.getReactionAt() != null));
        out.put("matchLater", own.stream().anyMatch(m -> "NOT_DONE".equals(m.getCrossmatch())));
        return out;
    }

    private static boolean late(BloodRequest r, List<BloodMatch> own) {
        return r.getStatus() == BloodRequest.Status.OPEN && r.getNeededAt().isBefore(HisClock.now()) && own.stream().filter(m -> OUT.contains(m.getStatus())).count() < r.getUnits();
    }

    /** What has to happen next: SAMPLE, GROUP, MATCH, READY (wait for the ward), ISSUED (in the ward), RUNNING, DONE or CANCELLED. */
    static String step(BloodRequest r, List<BloodMatch> own) {
        if (r.getStatus() != BloodRequest.Status.OPEN) return r.getStatus().name();
        if (own.stream().anyMatch(m -> m.getStatus() == Status.RUNNING)) return "RUNNING";
        if (own.stream().anyMatch(m -> m.getStatus() == Status.ISSUED)) return "ISSUED";
        if (missing(r, own) <= 0) return "READY";
        return r.getSampleReceivedAt() == null ? "SAMPLE" : r.getGroupedAt() == null ? "GROUP" : "MATCH";
    }

    private static long missing(BloodRequest r, List<BloodMatch> own) { return r.getUnits() - own.stream().filter(m -> m.getStatus() == Status.RESERVED || OUT.contains(m.getStatus())).count(); }

    @Transactional(readOnly = true)
    public Map<String, Object> view(Long id) {
        BloodRequest r = find(id);
        List<BloodMatch> own = of(id);
        Component c = Component.of(r.getComponent());
        Map<String, Object> out = row(r, own);
        out.put("missing", Math.max(0, missing(r, own)));
        out.put("matches", own);
        out.put("readings", own.isEmpty() ? Map.of() : readings.findByMatchIdInOrderByRecordedAtAscIdAsc(own.stream().map(BloodMatch::getId).toList()).stream().collect(Collectors.groupingBy(x -> x.getMatch().getId())));
        out.put("sampleUntil", r.getSampleTakenAt() == null ? null : r.getSampleTakenAt().plusHours(hours()));
        out.put("known", known(r));
        out.put("earlier", requests.findByPatientIdOrderByRequestedAtDescIdDesc(r.getPatient().getId()).stream().filter(x -> !x.getId().equals(id)).limit(10).map(x -> row(x, of(x.getId()))).toList());
        out.put("timeline", activity.timeline(LOG, id));
        if (perm.has("BLOODBANK_EDIT") && r.getStatus() == BloodRequest.Status.OPEN) {
            Set<Long> refused = own.stream().filter(m -> m.getStatus() == Status.REFUSED).map(m -> m.getUnit().getId()).collect(Collectors.toSet());
            out.put("fitting", units.findByStatusInOrderByExpiresAtAscIdAsc(Set.of(BloodUnit.Status.AVAILABLE)).stream()
                    .filter(u -> c.name().equals(u.getComponent()) && u.getExpiresAt().isAfter(HisClock.now()) && !refused.contains(u.getId()) && fitsUnknown(c, u.getBloodGroup(), r))
                    // The same group first, so that O- stays for emergencies; then what ends first
                    .sorted(Comparator.comparing((BloodUnit u) -> !u.getBloodGroup().equals(r.getBloodGroup() == null && c.hasCells() ? "O-" : r.getBloodGroup()))).toList());
        }
        return out;
    }

    @Transactional(readOnly = true)
    public long open() { return requests.countByStatus(BloodRequest.Status.OPEN); }

    /** Requests that wait for the blood bank, for the home page: the urgent ones and those that are late. */
    @Transactional(readOnly = true)
    public List<BloodRequest> pressing() {
        return list(null, null).stream().filter(x -> Set.of("SAMPLE", "GROUP", "MATCH").contains(String.valueOf(x.get("step")))).filter(x -> Boolean.TRUE.equals(x.get("late")) || !"ROUTINE".equals(((BloodRequest) x.get("request")).getUrgency())).map(x -> (BloodRequest) x.get("request")).toList();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private int hours() { return rules.get().getBloodReserveHours(); }

    private BloodRequest find(Long id) { return requests.findById(id).orElseThrow(() -> ApiException.notFound("Request")); }

    private BloodRequest open(Long id) {
        BloodRequest r = find(id);
        locks.patient(r.getPatient().getId(), r);
        if (r.getStatus() != BloodRequest.Status.OPEN) throw ApiException.conflict("This request is closed");
        return r;
    }

    private List<BloodMatch> of(Long requestId) { return matches.findByRequestIdInOrderByIdAsc(List.of(requestId)); }

    /** One unit of this request, as the last change left it. */
    private BloodMatch one(Long id, Long matchId) {
        BloodMatch m = matches.findById(matchId).filter(x -> x.getRequest().getId().equals(id)).orElseThrow(() -> ApiException.notFound("Unit"));
        return locks.patient(m.getRequest().getPatient().getId(), m);
    }

    private BloodMatch at(Long id, Long matchId, Status status, String otherwise) {
        BloodMatch m = one(id, matchId);
        if (m.getStatus() != status) throw ApiException.conflict(otherwise);
        return m;
    }

    /** Four eyes: the second person must not be the one who is signed in. */
    private String second(Map<String, Object> body, String key, String what) {
        String name = required(body, key, what);
        if (name.equalsIgnoreCase(perm.currentName())) throw ApiException.badRequest("A second person has to check it. You are signed in yourself.");
        return name;
    }

    private static List<Long> numbers(Map<String, Object> body, String key) {
        try { return BloodDonorService.texts(body, key).stream().map(Long::valueOf).distinct().toList(); } catch (NumberFormatException e) { throw ApiException.badRequest("Choose the units"); }
    }

    private static Map<String, Object> only(Map<String, Object> body, String... fields) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (String f : fields) if (body.containsKey(f)) out.put(f, body.get(f));
        return out;
    }

    private static LocalDateTime time(Map<String, Object> body, String key, LocalDateTime usual) {
        if (str(body, key) == null) return usual;
        try { return LocalDateTime.parse(str(body, key)); } catch (DateTimeParseException e) { throw ApiException.badRequest("Enter a date and a time"); }
    }
}
