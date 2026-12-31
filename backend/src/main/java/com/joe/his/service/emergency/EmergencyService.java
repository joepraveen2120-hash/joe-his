package com.joe.his.service.emergency;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.common.HospitalSettings;
import com.joe.his.entity.emergency.*;
import com.joe.his.entity.emergency.EmergencyVisit.Status;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.pharmacy.PharmacyOrder;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.entity.user.AppUser.Role;
import com.joe.his.repository.*;
import com.joe.his.repository.clinical.PatientAllergyRepository;
import com.joe.his.repository.emergency.*;
import com.joe.his.repository.ipd.IpdEncounterRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.*;
import com.joe.his.service.bloodbank.BloodRequestService;
import com.joe.his.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.stream.Collectors;

import static com.joe.his.util.BodyMapper.*;

/** The emergency department: arrival → triage → doctor → treatment → home, a bed, another hospital. */
@Service
@RequiredArgsConstructor
@Transactional
public class EmergencyService {

    public static final String LOG = "EMERGENCY";
    private static final Set<Status> HERE = EnumSet.of(Status.OPEN, Status.BED);
    private static final Set<String> MODES = Set.of("WALKED", "VEHICLE", "AMBULANCE", "POLICE", "REFERRED");
    private static final Set<String> KINDS = Set.of("MEDICINE", "FLUID", "PROCEDURE");
    private static final Set<String> NOTES = Set.of("PROGRESS", "NURSING", "SPECIALIST", "FAMILY", "HANDOVER");
    private static final Set<String> OUTCOMES = Set.of("HOME", "ADMITTED", "TRANSFERRED", "LEFT", "AGAINST_ADVICE", "DIED", "BROUGHT_DEAD");
    private static final Set<String> DEAD = Set.of("DIED", "BROUGHT_DEAD");
    /** Everything about the illness: only for those who treat the patient. */
    private static final String[] CLINICAL = {"history", "background", "airway", "breathing", "circulation", "disability", "exposure", "examination", "diagnosis", "icd10Code", "plan", "assessedAt", "assessedBy", "triageNote",
            "summary", "advice", "warningSigns", "causeOfDeath", "legalStory", "legalInjuries", "legalEvidence", "pathwayTimes"};
    /** How often the vital signs are to be measured, by level, in minutes. */
    private static final int[] SIGNS_EVERY = {0, 15, 30, 60, 120, 240};
    /** Triage is due within so many minutes, whatever the illness is. */
    private static final int TRIAGE_MINUTES = 10;
    private static final int PLACES = 4;
    private static final DateTimeFormatter CLOCK = DateTimeFormatter.ofPattern("d MMM HH:mm", Locale.ENGLISH);

    private final EmergencyVisitRepository visits;
    private final EmergencyObservationRepository observations;
    private final EmergencyTreatmentRepository treatments;
    private final EmergencyNoteRepository notes;
    private final PatientRepository patients;
    private final PatientAllergyRepository allergies;
    private final DoctorRepository doctors;
    private final DepartmentRepository departments;
    private final AdmissionRepository admissions;
    private final AppointmentRepository appointments;
    private final IpdEncounterRepository encounters;
    private final LabOrderRepository labs;
    private final RadiologyOrderRepository scans;
    private final PharmacyOrderRepository pharmacyOrders;
    private final MedicineRepository medicines;
    private final ServiceRepository services;
    private final Prescriptions prescriptions;
    private final BloodRequestService blood;
    private final FollowUpService followUps;
    private final HospitalRules rules;
    private final RecordNumbers numbers;
    private final Locks locks;
    private final ActivityService activity;
    private final NotificationService notifications;
    private final PermissionGuard perm;
    private final BodyMapper mapper;

    // ── Arrival ───────────────────────────────────────────────────────────────

    /** The patient is known (patientId), new (firstName …) or nobody knows who it is (unknown). */
    public EmergencyVisit arrive(Map<String, Object> body) {
        String complaint = required(body, "complaint", "What is wrong"), mode = str(body, "arrivalMode") == null ? "WALKED" : str(body, "arrivalMode");
        if (!MODES.contains(mode)) throw ApiException.badRequest("Choose how the patient came");
        LocalDateTime at = time(body, "arrivedAt", HisClock.now());
        if (at.isBefore(HisClock.now().minusDays(1))) throw ApiException.badRequest("The arrival cannot be entered more than one day later");
        boolean unknown = bool(body, "unknown");
        Patient p = id(body, "patientId") != null ? patients.findById(id(body, "patientId")).orElseThrow(() -> ApiException.notFound("Patient")) : register(body, unknown, at);
        locks.patient(p.getId());
        if ("DECEASED".equals(p.getStatus())) throw ApiException.conflict(People.name(p) + " is recorded as deceased. Check that this is the right patient.");
        visits.findByPatientIdOrderByArrivedAtDescIdDesc(p.getId()).stream().filter(v -> HERE.contains(v.getStatus())).findFirst().ifPresent(v -> {
            throw ApiException.conflict(People.name(p) + " is in the emergency department already, since " + v.getArrivedAt().format(CLOCK) + ".");
        });
        admissions.findByPatientIdOrderById(p.getId()).stream().filter(Admission::isInHouse).findFirst().ifPresent(a -> {
            throw ApiException.conflict(People.name(p) + " is a patient of the hospital now" + (a.getBed() != null ? ", in bed " + a.getBed().getBedNumber() : "") + ". A new visit is not possible.");
        });

        EmergencyVisit v = new EmergencyVisit();
        mapper.apply(v, only(body, "broughtBy", "broughtByPhone", "referredFrom", "since", "legalKind", "policeStation", "policeReference"));
        v.setComplaint(complaint);
        v.setArrivalMode(mode);
        v.setMedicoLegal(bool(body, "medicoLegal"));
        v.setUnknownPerson(unknown);
        v.setPatient(p);
        v.setArrivedAt(at);
        v.setVisitNumber(Numbers.temporary());
        visits.save(v);
        v.setVisitNumber(Numbers.of("ER", v.getId()));
        activity.log(LOG, v.getId(), "Arrived", complaint);
        if (str(body, "level") != null) triage(v, body);
        return v;
    }

    private Patient register(Map<String, Object> body, boolean unknown, LocalDateTime at) {
        String gender = str(body, "gender");
        if (!Set.of("MALE", "FEMALE", "OTHER").contains(String.valueOf(gender))) throw ApiException.badRequest("Choose the sex of the patient");
        Patient p = new Patient();
        p.setGender(gender);
        p.setStatus("ACTIVE");
        p.setPhone(Objects.requireNonNullElse(str(body, "phone"), ""));
        p.setDateOfBirth(born(body));
        if (unknown) {
            boolean child = p.getDateOfBirth().isAfter(HisClock.today().minusYears(14));
            p.setFirstName("Unknown");
            p.setLastName((child ? "MALE".equals(gender) ? "boy" : "FEMALE".equals(gender) ? "girl" : "child" : "MALE".equals(gender) ? "man" : "FEMALE".equals(gender) ? "woman" : "person") + ", " + at.format(CLOCK));
        } else {
            p.setFirstName(required(body, "firstName", "The first name"));
            p.setLastName(Objects.requireNonNullElse(str(body, "lastName"), ""));
            if (!bool(body, "sure")) twice(p, true);
        }
        return numbers.save(RecordNumbers.Kind.PATIENT, p, Patient::setMrn, patients);
    }

    /** Date of birth, or the age as people know it: 45 (years), 8 (MONTHS) or 5 (DAYS). */
    private static LocalDate born(Map<String, Object> body) {
        if (str(body, "dateOfBirth") != null) {
            LocalDate day;
            try { day = LocalDate.parse(str(body, "dateOfBirth")); } catch (DateTimeParseException e) { throw ApiException.badRequest("Enter the date of birth as a date"); }
            if (day.isAfter(HisClock.today()) || day.isBefore(HisClock.today().minusYears(125))) throw ApiException.badRequest("Check the date of birth");
            return day;
        }
        Integer age = whole(body, "age", 0, 120, "The age");
        if (age == null) throw ApiException.badRequest("Enter the age, or the date of birth");
        return switch (String.valueOf(str(body, "ageIn"))) {
            case "DAYS" -> HisClock.today().minusDays(age);
            case "MONTHS" -> HisClock.today().minusMonths(age);
            default -> HisClock.today().minusYears(age).withDayOfYear(1);
        };
    }

    /** Somebody who was here before must not get a second record. */
    private void twice(Patient p, boolean ageKnown) {
        String phone = digits(p.getPhone());
        List<Map<String, Object>> same = patients.search(p.getFirstName()).stream()
                .filter(x -> !x.getId().equals(p.getId()) && x.getFirstName().equalsIgnoreCase(p.getFirstName()) && "ACTIVE".equals(x.getStatus()))
                .filter(x -> !phone.isEmpty() && phone.equals(digits(x.getPhone())) || x.getLastName().equalsIgnoreCase(p.getLastName()) && (!ageKnown || Math.abs(x.getDateOfBirth().getYear() - p.getDateOfBirth().getYear()) <= 2))
                .limit(5).map(x -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", x.getId());
                    m.put("name", People.name(x));
                    m.put("mrn", x.getMrn());
                    m.put("gender", x.getGender());
                    m.put("dateOfBirth", x.getDateOfBirth());
                    m.put("phone", x.getPhone());
                    return m;
                }).toList();
        if (!same.isEmpty()) throw ApiException.question("known", same.size() == 1 ? "A patient with this name is registered already." : same.size() + " patients with this name are registered already.", Map.of("patients", same));
    }

    /**
     * The unknown person has a name now. Either the temporary record gets it, or the visit moves to the record this person has already.
     */
    public void identify(Long id, Map<String, Object> body) {
        EmergencyVisit v = here(id);
        if (!Boolean.TRUE.equals(v.getUnknownPerson())) throw ApiException.conflict("The name of this patient is known");
        Patient old = v.getPatient();
        String before = People.name(old);
        if (id(body, "patientId") != null) {
            Patient known = patients.findById(id(body, "patientId")).orElseThrow(() -> ApiException.notFound("Patient"));
            if (known.getId().equals(old.getId())) throw ApiException.badRequest("Choose the record that this person has already");
            locks.patient(known.getId());
            if ("DECEASED".equals(known.getStatus())) throw ApiException.conflict(People.name(known) + " is recorded as deceased");
            if (v.getStatus() == Status.BED) throw ApiException.conflict("Take back the request for a bed first, then ask for it again under the right name");
            if (admissions.findByPatientIdOrderById(known.getId()).stream().anyMatch(Admission::isInHouse)) throw ApiException.conflict(People.name(known) + " is a patient of the hospital now. This must be somebody else.");
            if (visits.findByPatientIdOrderByArrivedAtDescIdDesc(known.getId()).stream().anyMatch(x -> HERE.contains(x.getStatus()))) throw ApiException.conflict(People.name(known) + " has another open visit here. This must be somebody else.");
            labs.findByPatientIdOrderByIdDesc(old.getId()).forEach(o -> o.setPatient(known));
            scans.findByPatientIdOrderByIdDesc(old.getId()).forEach(o -> o.setPatient(known));
            pharmacyOrders.findByPatientIdOrderByIdDesc(old.getId()).forEach(o -> o.setPatient(known));
            allergies.findByPatientIdOrderByStatusAscIdDesc(old.getId()).forEach(a -> a.setPatient(known));
            visits.findByPatientIdOrderByArrivedAtDescIdDesc(old.getId()).forEach(x -> x.setPatient(known));
            blood.identified(old, before, known);
            old.setStatus("INACTIVE");
            patients.save(old);
            v.setPatient(known);
            activity.log(LOG, id, "Identified", before + " is " + People.name(known) + ", " + People.number(known) + ". The temporary record " + People.number(old) + " is closed.");
        } else {
            old.setFirstName(required(body, "firstName", "The first name"));
            old.setLastName(Objects.requireNonNullElse(str(body, "lastName"), ""));
            boolean ageKnown = str(body, "dateOfBirth") != null || str(body, "age") != null;
            if (str(body, "gender") != null) old.setGender(str(body, "gender"));
            if (ageKnown) old.setDateOfBirth(born(body));
            if (str(body, "phone") != null) old.setPhone(str(body, "phone"));
            if (!bool(body, "sure")) twice(old, ageKnown);
            patients.save(old);
            blood.identified(old, before, old);
            activity.log(LOG, id, "Identified", before + " is " + People.name(old));
        }
        v.setUnknownPerson(false);
    }

    // ── Triage, place, doctor ─────────────────────────────────────────────────

    public void triage(Long id, Map<String, Object> body) { triage(here(id), body); }

    private void triage(EmergencyVisit v, Map<String, Object> body) {
        Integer level = whole(body, "level", 1, 5, "The level"), before = v.getLevel();
        if (level == null) throw ApiException.badRequest("Choose how urgent it is");
        v.setLevel(level);
        if (before == null) {
            v.setTriagedAt(HisClock.now());
            v.setTriagedBy(perm.currentName());
        }
        if (str(body, "triageNote") != null) v.setTriageNote(str(body, "triageNote"));
        if (body.containsKey("place")) place(v, str(body, "place"));
        if (id(body, "doctorId") != null) v.setDoctor(doctor(id(body, "doctorId")));
        measure(v, body, false);
        if (level.equals(before)) return;
        activity.log(LOG, v.getId(), before == null ? "Triage: level " + level : "Level changed from " + before + " to " + level, v.getTriageNote());
        if (level <= 2 && (before == null || level < before))
            notifications.notifyDoctors("EMERGENCY", "EMERGENCY_URGENT", (level == 1 ? "At once: " : "Very urgent: ") + People.name(v.getPatient()) + ", " + v.getComplaint() + (v.getPlace() != null ? " (" + v.getPlace() + ")" : ""), v.getId(), v.getDoctor(), department());
    }

    public void move(Long id, String place) {
        EmergencyVisit v = here(id);
        String before = v.getPlace();
        place(v, place);
        if (!Objects.equals(before, place)) activity.log(LOG, id, "Moved", (before == null ? "Waiting room" : before) + " → " + (place == null ? "Waiting room" : place));
    }

    /** Two patients never share a place. Without a place the patient sits in the waiting room. */
    private void place(EmergencyVisit v, String place) {
        if (place != null && !place.equals(v.getPlace())) {
            locks.task(PLACES);
            if (!rules.get().getEmergencyPlaces().contains(place)) throw ApiException.badRequest("There is no place with the name " + place);
            visits.findByStatusInOrderByArrivedAtAscIdAsc(HERE).stream().filter(x -> !x.getId().equals(v.getId()) && place.equals(x.getPlace())).findFirst().ifPresent(x -> {
                throw ApiException.conflict(place + " is taken by " + People.name(x.getPatient()) + ".");
            });
        }
        v.setPlace(place);
    }

    /** A doctor takes over. The first one ends the waiting time. */
    public void takeOver(Long id, Map<String, Object> body) {
        EmergencyVisit v = here(id);
        Doctor d = id(body, "doctorId") != null ? doctor(id(body, "doctorId")) : perm.currentDoctor().orElseThrow(() -> ApiException.badRequest("Choose the doctor"));
        if (v.getLevel() == null) throw ApiException.conflict("Do the triage first");
        boolean first = v.getSeenAt() == null, change = v.getDoctor() == null || !v.getDoctor().getId().equals(d.getId());
        if (!first && !change) return;
        v.setDoctor(d);
        if (first) v.setSeenAt(HisClock.now());
        if (body.containsKey("place")) place(v, str(body, "place"));
        activity.log(LOG, id, first ? "Seen by a doctor" : "Handed over to another doctor", People.name(d));
    }

    // ── Assessment and treatment ──────────────────────────────────────────────

    public void assess(Long id, Map<String, Object> body) {
        EmergencyVisit v = here(id);
        onlyDoctors("writes the assessment");
        if (v.getLevel() == null) throw ApiException.conflict("Do the triage first");
        mapper.apply(v, only(body, "history", "background", "airway", "breathing", "circulation", "disability", "exposure", "examination", "diagnosis", "icd10Code", "plan"));
        boolean first = v.getAssessedAt() == null;
        v.setAssessedAt(HisClock.now());
        v.setAssessedBy(perm.currentName());
        if (v.getDoctor() == null) perm.currentDoctor().ifPresent(v::setDoctor);
        if (v.getSeenAt() == null) v.setSeenAt(HisClock.now());
        activity.log(LOG, id, first ? "Assessment written" : "Assessment changed", v.getDiagnosis());
    }

    public void observe(Long id, Map<String, Object> body) { measure(here(id), body, true); }

    private void measure(EmergencyVisit v, Map<String, Object> body, boolean needed) {
        EmergencyObservation o = entry(new EmergencyObservation(), v, body, "temperature", "pulse", "systolic", "diastolic", "respiratoryRate", "spo2", "gcs", "painScore", "bloodSugar", "weight", "oxygen", "note");
        if (o.isEmpty()) {
            if (needed) throw ApiException.badRequest("Enter at least one value");
            return;
        }
        possible(o.getTemperature(), 20, 45, "The temperature");
        possible(o.getPulse(), 0, 300, "The pulse");
        possible(o.getSystolic(), 0, 320, "The upper blood pressure");
        possible(o.getDiastolic(), 0, 220, "The lower blood pressure");
        possible(o.getRespiratoryRate(), 0, 120, "The number of breaths");
        possible(o.getSpo2(), 0, 100, "The oxygen saturation");
        possible(o.getGcs(), 3, 15, "The Glasgow Coma Scale");
        possible(o.getPainScore(), 0, 10, "The pain");
        possible(o.getBloodSugar(), 5, 2000, "The blood sugar");
        possible(o.getWeight(), 0.3, 500, "The weight");
        if (o.getSystolic() != null && o.getDiastolic() != null && o.getDiastolic() > o.getSystolic()) throw ApiException.badRequest("The lower blood pressure cannot be above the upper one");
        observations.save(o);
    }

    public void order(Long id, Map<String, Object> body) {
        EmergencyVisit v = here(id);
        EmergencyTreatment t = entry(new EmergencyTreatment(), v, body, "kind", "name", "dose", "route", "quantity", "instructions");
        if (!KINDS.contains(String.valueOf(t.getKind()))) throw ApiException.badRequest("Choose medicine, fluid or procedure");
        if (id(body, "medicineId") != null) t.setMedicine(medicines.findById(id(body, "medicineId")).orElseThrow(() -> ApiException.notFound("Medicine")));
        if (t.getName() == null && t.getMedicine() != null) t.setName(t.getMedicine().getMedicineName());
        if (t.getName() == null) throw ApiException.badRequest("PROCEDURE".equals(t.getKind()) ? "Enter the procedure" : "Choose the medicine");
        if (!"PROCEDURE".equals(t.getKind()) && t.getDose() == null) throw ApiException.badRequest("Enter the dose");
        if ("PROCEDURE".equals(t.getKind())) services.findAll().stream().filter(s -> t.getName().equalsIgnoreCase(s.getServiceName())).findFirst().ifPresent(t::setService);
        if (t.getQuantity() == null) t.setQuantity(1);
        possible(t.getQuantity(), 1, 500, "The quantity");
        treatments.save(t);
        activity.log(LOG, id, "PROCEDURE".equals(t.getKind()) ? "Procedure asked for" : "Medicine ordered", what(t));
        if (bool(body, "done")) done(t, body);
    }

    public void carryOut(Long id, Long treatmentId, Map<String, Object> body) { done(waiting(here(id), treatmentId), body); }

    private void done(EmergencyTreatment t, Map<String, Object> body) {
        t.setStatus("DONE");
        t.setDoneAt(time(body, "doneAt", HisClock.now()));
        t.setDoneBy(str(body, "doneBy") != null ? str(body, "doneBy") : perm.currentName());
        t.setResult(str(body, "result"));
        activity.log(LOG, t.getVisit().getId(), "PROCEDURE".equals(t.getKind()) ? "Procedure done" : "Medicine given", what(t));
    }

    public void cancelTreatment(Long id, Long treatmentId, String reason) {
        EmergencyTreatment t = waiting(here(id), treatmentId);
        t.setStatus("CANCELLED");
        t.setResult(reason);
        activity.log(LOG, id, "Order cancelled", what(t) + ": " + reason);
    }

    private EmergencyTreatment waiting(EmergencyVisit v, Long treatmentId) {
        EmergencyTreatment t = treatments.findById(treatmentId).filter(x -> x.getVisit().getId().equals(v.getId())).orElseThrow(() -> ApiException.notFound("Order"));
        if (!"ORDERED".equals(t.getStatus())) throw ApiException.conflict("DONE".equals(t.getStatus()) ? "This is done already, by " + t.getDoneBy() : "This order is cancelled");
        return t;
    }

    private static String what(EmergencyTreatment t) { return t.getName() + (t.getDose() != null ? " " + t.getDose() : "") + (t.getRoute() != null ? ", " + t.getRoute() : ""); }

    public void note(Long id, Map<String, Object> body) {
        EmergencyNote n = entry(new EmergencyNote(), here(id), body, "kind", "text");
        if (n.getText() == null) throw ApiException.badRequest("Write the note");
        if (!NOTES.contains(String.valueOf(n.getKind()))) throw ApiException.badRequest("Choose the kind of note");
        notes.save(n);
    }

    // ── Where minutes count ───────────────────────────────────────────────────

    public void startPathway(Long id, String key) {
        EmergencyVisit v = here(id);
        if (key == null) {
            if (v.getPathway() != null) activity.log(LOG, id, "Fast track ended", Pathways.of(v.getPathway()).map(Pathways.Pathway::name).orElse(null));
            v.setPathway(null);
            v.setPathwayTimes(null);
            return;
        }
        Pathways.Pathway p = Pathways.of(key).orElseThrow(() -> ApiException.badRequest("Choose the illness"));
        if (key.equals(v.getPathway())) return;
        v.setPathway(key);
        v.setPathwayTimes(new LinkedHashMap<>());
        activity.log(LOG, id, "Fast track started", p.name());
        notifications.notifyDoctors("EMERGENCY", "EMERGENCY_PATHWAY", p.name() + " in the emergency department: " + People.name(v.getPatient()) + (v.getPlace() != null ? ", " + v.getPlace() : ""), id, v.getDoctor(), department());
    }

    /** Marks a step as done at a time, or takes the mark away again. The last step often happens in the heart or stroke unit, so one day later it is still possible. */
    public void pathwayStep(Long id, Map<String, Object> body) {
        EmergencyVisit v = find(id);
        locks.patient(v.getPatient().getId(), v);
        if (v.getStatus() == Status.CLOSED && v.getClosedAt().isBefore(HisClock.now().minusDays(1))) throw ApiException.conflict("This visit ended more than a day ago");
        Pathways.Step step = Pathways.of(v.getPathway()).stream().flatMap(p -> p.steps().stream()).filter(s -> s.key().equals(str(body, "step"))).findFirst().orElseThrow(() -> ApiException.badRequest("There is no such step"));
        Map<String, String> times = new LinkedHashMap<>(Optional.ofNullable(v.getPathwayTimes()).orElse(Map.of()));
        if (bool(body, "undo")) times.remove(step.key());
        else {
            LocalDateTime at = time(body, "at", HisClock.now());
            if (at.isBefore(v.getArrivedAt().minusHours(6))) throw ApiException.badRequest("This is long before the arrival");
            times.put(step.key(), at.withNano(0).toString());
        }
        v.setPathwayTimes(times);
        activity.log(LOG, id, bool(body, "undo") ? "Step taken back" : "Step done", step.name());
    }

    // ── Medico-legal case ─────────────────────────────────────────────────────

    public void legal(Long id, Map<String, Object> body) {
        EmergencyVisit v = find(id);
        locks.patient(v.getPatient().getId(), v);
        boolean is = bool(body, "medicoLegal"), was = Boolean.TRUE.equals(v.getMedicoLegal());
        if (!is && v.getPoliceToldAt() != null) throw ApiException.conflict("The police was told about this case. It stays in the register.");
        v.setMedicoLegal(is);
        if (is) {
            mapper.apply(v, only(body, "legalKind", "legalStory", "legalInjuries", "legalEvidence", "policeStation", "policeReference"));
            if (v.getLegalKind() == null) throw ApiException.badRequest("Choose what happened");
            if (bool(body, "policeTold") && v.getPoliceToldAt() == null) {
                required(body, "policeStation", "The police station");
                v.setPoliceToldAt(time(body, "policeToldAt", HisClock.now()));
                v.setPoliceToldBy(perm.currentName());
                activity.log(LOG, id, "Police told", v.getPoliceStation() + (v.getPoliceReference() != null ? ", " + v.getPoliceReference() : ""));
            }
        }
        if (is != was) activity.log(LOG, id, is ? "Marked as a medico-legal case" : "No longer a medico-legal case", null);
        else if (is) activity.log(LOG, id, "Medico-legal record changed", null);
    }

    // ── How it ends ───────────────────────────────────────────────────────────

    public void end(Long id, Map<String, Object> body) {
        EmergencyVisit v = here(id);
        String outcome = required(body, "outcome", "What happens next");
        if (!OUTCOMES.contains(outcome)) throw ApiException.badRequest("Choose what happens next");
        if (v.getStatus() == Status.BED) throw ApiException.conflict("This patient waits for a bed. Take back the request first.");
        boolean seen = !Set.of("LEFT", "BROUGHT_DEAD").contains(outcome);
        if (!"LEFT".equals(outcome)) onlyDoctors("decides this");
        else if (v.getSeenAt() != null) throw ApiException.conflict("A doctor has seen this patient already. The doctor ends the visit with “Leaves against advice”.");
        if (seen && v.getLevel() == null) throw ApiException.conflict("Do the triage first");
        if (str(body, "diagnosis") != null) mapper.apply(v, only(body, "diagnosis", "icd10Code"));
        if (seen && v.getDiagnosis() == null) throw ApiException.badRequest("Enter the diagnosis");
        List<EmergencyTreatment> open = treatments.findByVisitIdOrderByRecordedAtDescIdDesc(id).stream().filter(t -> "ORDERED".equals(t.getStatus())).toList();
        if (!open.isEmpty() && !bool(body, "sure"))
            throw ApiException.question("open", (open.size() == 1 ? "One order is" : open.size() + " orders are") + " not carried out yet: " + open.stream().map(EmergencyTreatment::getName).distinct().collect(Collectors.joining(", ")) + ".", Map.of());

        if (!DEAD.contains(outcome) && !"ADMITTED".equals(outcome) && blood.atBed(v.getPatient())) throw ApiException.conflict("Blood is with this patient. Record the end of the transfusion, or send the unit back first.");
        mapper.apply(v, only(body, "conditionAtEnd", "summary", "advice", "warningSigns", "reviewOn", "reviewWith"));
        if (v.getSeenAt() == null && seen) v.setSeenAt(HisClock.now());
        if (v.getDoctor() == null && seen) perm.currentDoctor().ifPresent(v::setDoctor);
        switch (outcome) {
            case "HOME" -> {
                required(body, "advice", "Advice for the patient");
                if (v.getReviewOn() != null && v.getReviewOn().isBefore(HisClock.today())) throw ApiException.badRequest("The next visit cannot lie in the past");
                PharmacyOrder rx = prescriptions.send(v.getPatient(), v.getDoctor(), "Emergency prescription — " + v.getDiagnosis(), lines(body));
                v.setPrescriptionId(rx == null ? null : rx.getId());
            }
            case "ADMITTED" -> requestBed(v, body);
            case "TRANSFERRED" -> {
                v.setSentTo(required(body, "sentTo", "The hospital"));
                required(body, "summary", "The summary for the next team");
                mapper.apply(v, only(body, "transport"));
            }
            case "AGAINST_ADVICE" -> required(body, "summary", "What the patient was told");
            case "DIED", "BROUGHT_DEAD" -> died(v, outcome, body);
            default -> { }
        }
        for (EmergencyTreatment t : open) {
            t.setStatus("CANCELLED");
            t.setResult("The visit ended");
        }
        v.setOutcome(outcome);
        v.setDecidedAt(HisClock.now());
        v.setDecidedBy(perm.currentName());
        if ("ADMITTED".equals(outcome)) v.setStatus(Status.BED);
        else {
            close(v);
            followUps.afterEmergency(v);
            boolean dead = DEAD.contains(outcome);
            blood.left(v.getPatient(), r -> dead || r.getAdmission() == null && !r.getRequestedAt().isBefore(v.getArrivedAt()), dead ? "The patient has died" : "The patient has left the emergency department");
        }
        activity.log(LOG, id, ENDS.get(outcome), switch (outcome) { case "TRANSFERRED" -> v.getSentTo(); case "ADMITTED" -> People.name(v.getAdmission().getDoctor()); case "LEFT" -> v.getSummary(); default -> v.getDiagnosis(); });
    }

    private static final Map<String, String> ENDS = Map.of("HOME", "Goes home", "ADMITTED", "Bed requested", "TRANSFERRED", "Sent to another hospital", "LEFT", "Left before a doctor had seen the patient",
            "AGAINST_ADVICE", "Leaves against medical advice", "DIED", "Patient died", "BROUGHT_DEAD", "Brought dead");

    private void close(EmergencyVisit v) {
        v.setStatus(Status.CLOSED);
        v.setClosedAt(HisClock.now());
    }

    private void requestBed(EmergencyVisit v, Map<String, Object> body) {
        List<Admission> stays = admissions.findByPatientIdOrderById(v.getPatient().getId());
        if (stays.stream().anyMatch(Admission::isInHouse)) throw ApiException.conflict("This patient has a bed already");
        if (stays.stream().anyMatch(a -> a.getStatus() == Admission.Status.PENDING)) throw ApiException.conflict("A bed was already requested for this patient");
        if (id(body, "doctorId") == null) throw ApiException.badRequest("Choose the doctor who takes the patient over");
        Doctor d = doctor(id(body, "doctorId"));
        Admission a = new Admission();
        a.setPatient(v.getPatient());
        a.setDoctor(d);
        a.setDepartment(id(body, "departmentId") != null ? departments.findById(id(body, "departmentId")).orElse(d.getDepartment()) : d.getDepartment());
        a.setAdmissionDate(HisClock.now());
        a.setStatus(Admission.Status.PENDING);
        a.setAdmissionReason(v.getDiagnosis());
        a.setAdmissionType("Transfer from ER");
        a.setPayer(str(body, "payer") != null ? str(body, "payer") : v.getPatient().getInsurancePayer() != null ? "Insurance" : "Cash");
        a.setPlaceWanted(str(body, "placeWanted") != null ? str(body, "placeWanted") : "WARD");
        v.setAdmission(numbers.save(RecordNumbers.Kind.ADMISSION, HisClock.today(), a, Admission::setAdmissionNumber, admissions));
        notifications.notifyRoles("ADT", "BED_REQUEST", "The emergency department needs " + ("ICU".equals(a.getPlaceWanted()) ? "an ICU bed" : "a bed") + " for " + People.name(v.getPatient()) + ": " + v.getDiagnosis(), a.getId(), Role.RECEPTIONIST, Role.NURSE);
    }

    private void died(EmergencyVisit v, String outcome, Map<String, Object> body) {
        LocalDateTime at = time(body, "diedAt", "DIED".equals(outcome) ? HisClock.now() : v.getArrivedAt());
        if ("DIED".equals(outcome) && at.isBefore(v.getArrivedAt())) throw ApiException.badRequest("The time of death lies before the arrival");
        v.setDiedAt(at);
        v.setCauseOfDeath(str(body, "causeOfDeath"));
        if ("DIED".equals(outcome)) required(body, "causeOfDeath", "The cause of death");
        v.getPatient().setStatus("DECEASED");
        patients.save(v.getPatient());
    }

    /** Only while the decision can still be put right: the request for a bed was not answered, or the patient left less than a day ago. */
    public void takeBack(Long id) {
        EmergencyVisit v = find(id);
        locks.patient(v.getPatient().getId(), v);
        if (v.getStatus() == Status.OPEN) throw ApiException.conflict("Nothing is decided yet");
        if (!"LEFT".equals(v.getOutcome())) onlyDoctors("takes back the decision");
        Admission a = v.getAdmission();
        if (a != null) {
            if (a.getStatus() != Admission.Status.PENDING) throw ApiException.conflict("The patient has a bed already. Use the admission desk now.");
            v.setAdmission(null);
            visits.saveAndFlush(v);
            admissions.delete(a);
        } else if (v.getClosedAt() == null || v.getClosedAt().isBefore(HisClock.now().minusDays(1))) throw ApiException.conflict("This visit ended more than a day ago. Start a new one.");
        if (visits.findByPatientIdOrderByArrivedAtDescIdDesc(v.getPatient().getId()).stream().anyMatch(x -> !x.getId().equals(id) && HERE.contains(x.getStatus()))) throw ApiException.conflict("This patient has a newer visit that is open");
        if (admissions.findByPatientIdOrderById(v.getPatient().getId()).stream().anyMatch(Admission::isInHouse)) throw ApiException.conflict("This patient is in a ward now");
        if (v.getPrescriptionId() != null) pharmacyOrders.findById(v.getPrescriptionId()).ifPresent(o -> {
            locks.pharmacyOrder(o.getId());
            if (o.getStatus() == PharmacyOrder.Status.DISPENSED) throw ApiException.conflict("The pharmacy has given out the medicines already. Start a new visit.");
            o.setStatus(PharmacyOrder.Status.CANCELLED);
        });
        if (DEAD.contains(v.getOutcome())) {
            v.getPatient().setStatus("ACTIVE");
            patients.save(v.getPatient());
        }
        followUps.emergencyGoesOn(id);
        activity.log(LOG, id, "Decision taken back", ENDS.get(v.getOutcome()));
        v.setStatus(Status.OPEN);
        v.setOutcome(null);
        v.setDecidedAt(null);
        v.setDecidedBy(null);
        v.setClosedAt(null);
        v.setPrescriptionId(null);
        v.setDiedAt(null);
        v.setCauseOfDeath(null);
        // Somebody else may lie there by now
        if (v.getPlace() != null && visits.findByStatusInOrderByArrivedAtAscIdAsc(HERE).stream().anyMatch(x -> !x.getId().equals(id) && v.getPlace().equals(x.getPlace()))) v.setPlace(null);
    }

    /** The admission desk gave the patient a bed: the visit ends and belongs to this stay. */
    public void admitted(Admission a) {
        EmergencyVisit v = visits.findByPatientIdOrderByArrivedAtDescIdDesc(a.getPatient().getId()).stream().filter(x -> HERE.contains(x.getStatus())).findFirst().orElse(null);
        if (v == null) return;
        Admission asked = v.getAdmission();
        v.setAdmission(a);
        if (v.getOutcome() == null) {
            v.setOutcome("ADMITTED");
            v.setDecidedAt(HisClock.now());
            v.setDecidedBy(perm.currentName());
        }
        close(v);
        visits.saveAndFlush(v);
        blood.follow(a);
        // The ward reads there why the patient is here
        encounters.findByAdmissionId(a.getId()).ifPresent(e -> {
            if (v.getDiagnosis() != null) e.setAdmissionDiagnosis(v.getDiagnosis());
            if (e.getIcd10Code() == null) e.setIcd10Code(v.getIcd10Code());
            if (e.getClinicalSummaryFromOpd() == null) e.setClinicalSummaryFromOpd(v.getSummary() != null ? v.getSummary() : v.getHistory());
        });
        // The desk made a stay of its own instead of answering the request
        if (asked != null && !asked.getId().equals(a.getId()) && asked.getStatus() == Admission.Status.PENDING) admissions.delete(asked);
        activity.log(LOG, v.getId(), "Admitted", (a.getWard() != null ? a.getWard().getWardName() : "No ward") + (a.getBed() != null ? ", bed " + a.getBed().getBedNumber() : ""));
    }

    // ── Reading ───────────────────────────────────────────────────────────────

    /** Everybody who is here now, the most urgent first. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> board() { return rows(visits.findByStatusInOrderByArrivedAtAscIdAsc(HERE)); }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> between(LocalDate from, LocalDate to) {
        if (to.isBefore(from) || to.isAfter(from.plusDays(366))) throw ApiException.badRequest("Choose a period of up to one year");
        boolean clinical = perm.treatsEmergency();
        return visits.findByArrivedAtBetweenOrderByArrivedAtDescIdDesc(from.atStartOfDay(), to.plusDays(1).atStartOfDay()).stream().map(v -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("visit", clinical ? v : reduced(v));
            row.put("limitMinutes", v.getLevel() == null ? null : rules.get().minutesFor(v.getLevel()));
            return row;
        }).toList();
    }

    private List<Map<String, Object>> rows(List<EmergencyVisit> list) {
        if (list.isEmpty()) return List.of();
        HospitalSettings limits = rules.get();
        boolean clinical = perm.treatsEmergency();
        List<Long> ids = list.stream().map(EmergencyVisit::getId).toList(), people = list.stream().map(v -> v.getPatient().getId()).toList();
        Map<Long, List<EmergencyObservation>> signs = clinical ? byVisit(observations.findByVisitIdInOrderByRecordedAtDescIdDesc(ids)) : Map.of();
        Map<Long, List<EmergencyTreatment>> orders = clinical ? byVisit(treatments.findByVisitIdInOrderByRecordedAtDescIdDesc(ids)) : Map.of();
        Map<Long, List<LabOrder>> tests = clinical ? labs.findByPatientIdInOrderByIdDesc(people).stream().collect(Collectors.groupingBy(o -> o.getPatient().getId())) : Map.of();
        Map<Long, List<RadiologyOrder>> pictures = clinical ? scans.findByPatientIdInOrderByIdDesc(people).stream().collect(Collectors.groupingBy(o -> o.getPatient().getId())) : Map.of();
        return list.stream().map(v -> {
            Map<String, Object> row = timing(v, limits);
            row.put("visit", clinical ? v : reduced(v));
            if (clinical) {
                EmergencyObservation last = signs.getOrDefault(v.getId(), List.of()).stream().findFirst().orElse(null);
                row.put("signs", last);
                row.put("signsLate", signsLate(v, last));
                row.put("treatmentsOpen", orders.getOrDefault(v.getId(), List.of()).stream().filter(t -> "ORDERED".equals(t.getStatus())).count());
                List<LabOrder> own = tests.getOrDefault(v.getPatient().getId(), List.of()).stream().filter(o -> !o.getCreatedDate().isBefore(v.getArrivedAt())).toList();
                List<RadiologyOrder> seen = pictures.getOrDefault(v.getPatient().getId(), List.of()).stream().filter(o -> !o.getCreatedDate().isBefore(v.getArrivedAt())).toList();
                row.put("labs", own.size());
                row.put("labsReady", own.stream().filter(o -> o.getStatus() == LabOrder.Status.RELEASED).count());
                row.put("scans", seen.size());
                row.put("scansReady", seen.stream().filter(o -> Set.of(RadiologyOrder.Status.APPROVED, RadiologyOrder.Status.DELIVERED).contains(o.getStatus())).count());
                row.put("critical", own.stream().anyMatch(o -> Boolean.TRUE.equals(o.getIsCritical()) && o.getCriticalAcknowledgedAt() == null));
                row.put("stepsLate", lateSteps(v).size());
            }
            return row;
        }).sorted(Comparator.comparing((Map<String, Object> r) -> Objects.requireNonNullElse(((EmergencyVisit) r.get("visit")).getLevel(), 0)).thenComparing(r -> ((EmergencyVisit) r.get("visit")).getArrivedAt())).toList();
    }

    /** What is late for one visit. The home page asks for it too. */
    static Map<String, Object> timing(EmergencyVisit v, HospitalSettings limits) {
        LocalDateTime due = switch (v.getStep()) {
            case "TRIAGE" -> v.getArrivedAt().plusMinutes(TRIAGE_MINUTES);
            case "DOCTOR" -> v.getArrivedAt().plusMinutes(limits.minutesFor(v.getLevel()));
            case "BED" -> v.getDecidedAt().plusMinutes(limits.getBedWaitMinutes());
            default -> null;
        };
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("dueAt", due);
        out.put("late", due != null && due.isBefore(HisClock.now()));
        out.put("limitMinutes", v.getLevel() == null ? null : limits.minutesFor(v.getLevel()));
        return out;
    }

    /** The visits that wait too long, for the home page: TRIAGE, DOCTOR or BED, with what is due. */
    @Transactional(readOnly = true)
    public Map<String, List<EmergencyVisit>> late() {
        HospitalSettings limits = rules.get();
        return visits.findByStatusInOrderByArrivedAtAscIdAsc(HERE).stream().filter(v -> Boolean.TRUE.equals(timing(v, limits).get("late"))).collect(Collectors.groupingBy(EmergencyVisit::getStep));
    }

    /** How many patients are here now. */
    @Transactional(readOnly = true)
    public long present() { return visits.countByStatusIn(HERE); }

    private static boolean signsLate(EmergencyVisit v, EmergencyObservation last) {
        if (v.getLevel() == null || HERE.stream().noneMatch(s -> s == v.getStatus())) return false;
        LocalDateTime since = last != null ? last.getRecordedAt() : v.getArrivedAt();
        return since.plusMinutes(SIGNS_EVERY[v.getLevel()]).isBefore(HisClock.now());
    }

    private static List<Pathways.Step> lateSteps(EmergencyVisit v) {
        Map<String, String> done = Optional.ofNullable(v.getPathwayTimes()).orElse(Map.of());
        return Pathways.of(v.getPathway()).stream().flatMap(p -> p.steps().stream()).filter(s -> !done.containsKey(s.key()) && v.getArrivedAt().plusMinutes(s.minutes()).isBefore(HisClock.now())).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> view(Long id) {
        EmergencyVisit v = find(id);
        boolean clinical = perm.treatsEmergency();
        List<EmergencyObservation> signs = clinical ? observations.findByVisitIdOrderByRecordedAtDescIdDesc(id) : List.of();
        Map<String, Object> out = timing(v, rules.get());
        out.put("visit", clinical ? v : reduced(v));
        out.put("clinical", clinical);
        out.put("observations", signs);
        out.put("signsLate", clinical && signsLate(v, signs.isEmpty() ? null : signs.get(0)));
        out.put("signsEvery", v.getLevel() == null ? null : SIGNS_EVERY[v.getLevel()]);
        out.put("treatments", clinical ? treatments.findByVisitIdOrderByRecordedAtDescIdDesc(id) : List.of());
        out.put("notes", clinical ? notes.findByVisitIdOrderByRecordedAtDescIdDesc(id) : List.of());
        out.put("pathways", clinical ? Pathways.ALL : List.of());
        out.put("earlier", visits.findByPatientIdOrderByArrivedAtDescIdDesc(v.getPatient().getId()).stream().filter(x -> x.getArrivedAt().isBefore(v.getArrivedAt())).limit(10).map(x -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", x.getId());
            m.put("visitNumber", x.getVisitNumber());
            m.put("arrivedAt", x.getArrivedAt());
            m.put("complaint", x.getComplaint());
            m.put("diagnosis", clinical ? x.getDiagnosis() : null);
            m.put("outcome", x.getOutcome());
            return m;
        }).toList());
        out.put("booked", appointments.findByPatientIdOrderById(v.getPatient().getId()).stream().filter(a -> a.getAppointmentDate().equals(HisClock.today()) && "BOOKED".equals(String.valueOf(a.getStatus()))).map(a -> People.name(a.getDoctor())).toList());
        out.put("prescription", clinical ? prescription(v) : null);
        out.put("followUp", v.getStatus() == Status.CLOSED ? followUps.ofEmergency(id) : null);
        out.put("timeline", clinical ? activity.timeline(LOG, id) : List.of());
        return out;
    }

    /** The medicines for home, as the pharmacy has them. */
    private Map<String, Object> prescription(EmergencyVisit v) {
        PharmacyOrder order = v.getPrescriptionId() == null ? null : pharmacyOrders.findById(v.getPrescriptionId()).orElse(null);
        if (order == null) return null;
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("orderNumber", order.getOrderNumber());
        out.put("status", order.getStatus());
        out.put("items", order.getItems().stream().map(i -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("name", i.getMedicineName());
            m.put("dose", i.getDose());
            m.put("often", i.getFrequency());
            m.put("long", i.getDuration());
            m.put("quantity", i.getQuantityPrescribed());
            m.put("about", i.getInstructions());
            return m;
        }).toList());
        return out;
    }

    /** For the desk: who came when and where the patient is, without the illness. */
    private static EmergencyVisit reduced(EmergencyVisit v) {
        EmergencyVisit copy = new EmergencyVisit();
        BeanUtils.copyProperties(v, copy, CLINICAL);
        return copy;
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private EmergencyVisit find(Long id) { return visits.findById(id).orElseThrow(() -> ApiException.notFound("Visit")); }

    /** A visit that can still be written in, as the last change left it. */
    private EmergencyVisit here(Long id) {
        EmergencyVisit v = find(id);
        locks.patient(v.getPatient().getId(), v);
        if (v.getStatus() == Status.CLOSED) throw ApiException.conflict("This visit has ended");
        return v;
    }

    private void onlyDoctors(String what) {
        if (!perm.isAdmin() && !perm.isRole(Role.DOCTOR)) throw ApiException.forbidden("Only a doctor " + what);
    }

    private Doctor doctor(Long id) { return doctors.findById(id).orElseThrow(() -> ApiException.notFound("Doctor")); }

    /** The emergency department in the list of departments, if there is one. */
    private Department department() {
        return departments.findAll().stream().filter(EmergencyService::isEmergency).findFirst().orElse(null);
    }

    public static boolean isEmergency(Department d) {
        return d != null && d.getName() != null && d.getName().toLowerCase(Locale.ROOT).matches(".*(emergency|casualty|trauma).*");
    }

    private <T extends EmergencyEntry> T entry(T target, EmergencyVisit v, Map<String, Object> body, String... fields) {
        mapper.apply(target, only(body, fields));
        target.setVisit(v);
        target.setRecordedAt(time(body, "recordedAt", HisClock.now()));
        target.setRecordedBy(perm.currentName());
        return target;
    }

    private static <T extends EmergencyEntry> Map<Long, List<T>> byVisit(List<T> list) { return list.stream().collect(Collectors.groupingBy(e -> e.getVisit().getId())); }

    private static Map<String, Object> only(Map<String, Object> body, String... fields) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (String f : fields) if (body.containsKey(f)) out.put(f, body.get(f));
        return out;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> lines(Map<String, Object> body) {
        return body.get("medicines") instanceof List<?> list ? list.stream().filter(Map.class::isInstance).map(x -> (Map<String, Object>) x).toList() : List.of();
    }

    /** A time the user may enter: not in the future. */
    private static LocalDateTime time(Map<String, Object> body, String key, LocalDateTime usual) {
        String text = str(body, key);
        if (text == null) return usual;
        LocalDateTime at;
        try { at = LocalDateTime.parse(text); } catch (DateTimeParseException e) { throw ApiException.badRequest("Enter a date and a time"); }
        if (at.isAfter(HisClock.now().plusMinutes(5))) throw ApiException.badRequest("The time is in the future");
        return at;
    }

    private static Integer whole(Map<String, Object> body, String key, int least, int most, String what) {
        String text = str(body, key);
        if (text == null) return null;
        try {
            int n = Integer.parseInt(text);
            possible(n, least, most, what);
            return n;
        } catch (NumberFormatException e) { throw ApiException.badRequest(what + " must be a whole number"); }
    }

    private static void possible(Number value, double least, double most, String what) {
        if (value != null && (value.doubleValue() < least || value.doubleValue() > most)) throw ApiException.badRequest(what + " must be between " + trim(least) + " and " + trim(most));
    }

    private static String trim(double n) { return n == Math.rint(n) ? String.valueOf((long) n) : String.valueOf(n); }

    private static String digits(String phone) {
        String d = phone == null ? "" : phone.replaceAll("\\D", "");
        return d.length() > 10 ? d.substring(d.length() - 10) : d;
    }
}
