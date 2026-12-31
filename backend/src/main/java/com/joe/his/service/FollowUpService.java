package com.joe.his.service;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.clinical.Consultation;
import com.joe.his.entity.emergency.EmergencyVisit;
import com.joe.his.entity.followup.*;
import com.joe.his.entity.ipd.DischargeSummary;
import com.joe.his.repository.*;
import com.joe.his.repository.emergency.EmergencyVisitRepository;
import com.joe.his.repository.followup.*;
import com.joe.his.repository.ipd.DischargeSummaryRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

import static com.joe.his.util.BodyMapper.*;

/** Patients who must be called or seen again, after a discharge, an OPD visit or a visit in the emergency department. */
@Service
@RequiredArgsConstructor
@Transactional
public class FollowUpService {

    private static final String LOG = "FOLLOWUP";
    /** Used when the discharge summary gives no review date. */
    private static final int DEFAULT_REVIEW_DAYS = 7;
    /** Older follow-up dates are history, not work. */
    private static final int SYNC_DAYS = 30;

    private final FollowUpRepository repo;
    private final FollowUpContactRepository contactRepo;
    private final PatientRepository patientRepo;
    private final DoctorRepository doctorRepo;
    private final AppointmentRepository appointmentRepo;
    private final DischargeSummaryRepository summaryRepo;
    private final EmergencyVisitRepository emergencyRepo;
    private final Locks locks;
    private final ActivityService activity;
    private final NotificationService notifications;
    private final PermissionGuard perm;

    // ── Creation ──────────────────────────────────────────────────────────────

    /** Every patient who goes home gets a review, on the date in the summary or a week later. */
    public void afterDischarge(Admission a, DischargeSummary summary) {
        if ("EXPIRED".equals(a.getDischargeType()) || repo.existsByAdmissionId(a.getId())) return;
        LocalDate leftOn = a.getDischargeDate() != null ? a.getDischargeDate().toLocalDate() : HisClock.today();
        FollowUp f = new FollowUp();
        f.setPatient(a.getPatient());
        f.setSource("IPD");
        f.setAdmission(a);
        f.setDoctor(a.getDoctor());
        f.setDepartment(a.getDepartment() != null ? a.getDepartment() : a.getDoctor().getDepartment());
        f.setDueDate(summary != null && summary.getFollowUpDate() != null ? summary.getFollowUpDate() : leftOn.plusDays(DEFAULT_REVIEW_DAYS));
        f.setPriority("AGAINST_MEDICAL_ADVICE".equals(a.getDischargeType()) ? "HIGH" : "NORMAL");
        f.setReason("Review after discharge" + (summary != null && summary.getFinalDiagnosis() != null ? ": " + summary.getFinalDiagnosis() : ""));
        f.setInstructions(summary != null ? summary.getFollowUpInstructions() : null);
        save(f);
    }

    private void fromConsultation(Consultation c) {
        FollowUp f = new FollowUp();
        f.setPatient(c.getPatient());
        f.setSource("OPD");
        f.setConsultation(c);
        f.setDoctor(c.getDoctor());
        f.setDepartment(c.getDoctor() != null ? c.getDoctor().getDepartment() : null);
        f.setDueDate(c.getFollowUpDate());
        f.setReason("OPD review" + (c.getDiagnosisDescription() != null ? ": " + c.getDiagnosisDescription() : ""));
        f.setInstructions(c.getAdvice());
        save(f);
    }

    /** On the day that the emergency doctor wrote down. Who left against advice is called on the next day. */
    public void afterEmergency(EmergencyVisit v) {
        boolean against = "AGAINST_ADVICE".equals(v.getOutcome());
        LocalDate due = v.getReviewOn() != null ? v.getReviewOn() : against ? HisClock.today().plusDays(1) : null;
        if (due == null || !against && !"HOME".equals(v.getOutcome())) return;
        FollowUp f = new FollowUp();
        f.setPatient(v.getPatient());
        f.setSource("EMERGENCY");
        f.setEmergencyVisitId(v.getId());
        f.setDoctor(v.getDoctor());
        f.setDepartment(v.getDoctor() != null ? v.getDoctor().getDepartment() : null);
        f.setDueDate(due);
        f.setPriority(against ? "HIGH" : "NORMAL");
        f.setReason((against ? "Left the emergency department against advice" : "Review after the emergency visit") + (v.getDiagnosis() != null ? ": " + v.getDiagnosis() : ""));
        f.setInstructions(java.util.stream.Stream.of(v.getReviewWith() == null ? null : "Next visit: " + v.getReviewWith(), v.getAdvice()).filter(Objects::nonNull).collect(Collectors.joining("\n")));
        save(f);
    }

    /** The decision was taken back and the patient is still in the emergency department: nobody has to be called for this visit. */
    public void emergencyGoesOn(Long visitId) {
        for (FollowUp f : repo.findByEmergencyVisitIdOrderById(visitId)) {
            if (Set.of("COMPLETED", "CLOSED").contains(f.getStatus())) continue;
            if ("PENDING".equals(f.getStatus()) && contactRepo.findByFollowUpIdOrderByContactedAtDescIdDesc(f.getId()).isEmpty()) {
                repo.delete(f);
                continue;
            }
            giveBackSlot(f);
            f.setStatus("CLOSED");
            f.setClosedReason("The visit in the emergency department goes on");
            f.setClosedBy(perm.currentName());
            f.setClosedAt(HisClock.now());
            activity.log(LOG, f.getId(), "Closed without review", f.getClosedReason());
        }
    }

    public FollowUp create(Map<String, Object> body) {
        if (id(body, "patientId") == null) throw ApiException.badRequest("Choose a patient");
        FollowUp f = new FollowUp();
        f.setPatient(patientRepo.findById(id(body, "patientId")).orElseThrow(() -> ApiException.notFound("Patient")));
        f.setSource("MANUAL");
        if (id(body, "doctorId") != null) doctorRepo.findById(id(body, "doctorId")).ifPresent(d -> { f.setDoctor(d); f.setDepartment(d.getDepartment()); });
        f.setDueDate(LocalDate.parse(required(body, "dueDate", "Due date")));
        f.setPriority("HIGH".equals(str(body, "priority")) ? "HIGH" : "NORMAL");
        f.setReason(required(body, "reason", "Reason"));
        f.setInstructions(str(body, "instructions"));
        return save(f);
    }

    private FollowUp save(FollowUp f) {
        f.setFollowUpNumber(Numbers.temporary());
        repo.save(f);
        f.setFollowUpNumber(Numbers.of("FU", f.getId()));
        activity.log(LOG, f.getId(), "Follow-up created", "Due " + Dates.day(f.getDueDate()));
        return f;
    }

    /** Picks up review dates that doctors wrote in consultations and discharge summaries. */
    public int sync() {
        locks.task(1);
        LocalDate since = HisClock.today().minusDays(SYNC_DAYS);
        List<Consultation> visits = repo.findVisitsWithoutFollowUp(since);
        List<DischargeSummary> stays = repo.findStaysWithoutFollowUp(since);
        visits.forEach(this::fromConsultation);
        stays.forEach(s -> afterDischarge(s.getAdmission(), s));
        return visits.size() + stays.size();
    }

    // ── Work ──────────────────────────────────────────────────────────────────

    public void contact(Long followUpId, Map<String, Object> body) {
        FollowUp f = open(followUpId);
        String result = required(body, "result", "Result");
        FollowUpContact c = new FollowUpContact();
        c.setFollowUp(f);
        c.setContactedAt(HisClock.now());
        c.setContactedBy(perm.currentName());
        c.setChannel(required(body, "channel", "Channel"));
        c.setResult(result);
        if ("REACHED".equals(result)) {
            c.setCondition(str(body, "condition"));
            c.setSymptoms(str(body, "symptoms"));
            c.setMedicationAdherence(str(body, "medicationAdherence"));
        }
        c.setNotes(str(body, "notes"));
        c.setEscalated(bool(body, "escalated"));
        c.setNextContactOn(str(body, "nextContactOn") != null ? LocalDate.parse(str(body, "nextContactOn")) : null);
        contactRepo.save(c);
        activity.log(LOG, followUpId, "Contact: " + result.toLowerCase().replace('_', ' '), c.getNotes());
        if (c.getEscalated()) {
            f.setPriority("HIGH");
            notifications.notifyDoctors("FOLLOWUP", "FOLLOWUP_ESCALATED", "Follow-up call needs a doctor: " + People.name(f.getPatient())
                    + (c.getSymptoms() != null ? ", " + c.getSymptoms() : ""), f.getId(), f.getDoctor(), f.getDepartment());
        }
    }

    public void book(Long followUpId, Long appointmentId) {
        FollowUp f = open(followUpId);
        if (appointmentId == null) throw ApiException.badRequest("Choose an appointment");
        Appointment ap = appointmentRepo.findById(appointmentId).orElseThrow(() -> ApiException.notFound("Appointment"));
        if (!ap.getPatient().getId().equals(f.getPatient().getId())) throw ApiException.badRequest("The appointment belongs to another patient");
        if (f.getAppointment() != null && !f.getAppointment().getId().equals(ap.getId())) giveBackSlot(f);
        f.setAppointment(ap);
        f.setStatus("BOOKED");
        activity.log(LOG, followUpId, "Appointment booked", ap.getAppointmentNumber() + " on " + Dates.day(ap.getAppointmentDate()) + " with " + People.name(ap.getDoctor()));
    }

    public void reschedule(Long followUpId, Map<String, Object> body) {
        FollowUp f = open(followUpId);
        LocalDate due = LocalDate.parse(required(body, "dueDate", "New date"));
        if (due.isBefore(HisClock.today())) throw ApiException.badRequest("The new date is in the past");
        activity.log(LOG, followUpId, "Rescheduled", Dates.day(f.getDueDate()) + " → " + Dates.day(due) + (str(body, "reason") != null ? ": " + str(body, "reason") : ""));
        giveBackSlot(f);
        f.setDueDate(due);
        f.setAppointment(null);
        f.setStatus("PENDING");
    }

    /** The doctor's slot is free again when the patient does not come on that day. */
    private void giveBackSlot(FollowUp f) {
        Appointment ap = f.getAppointment();
        if (ap == null || ap.getStatus() != Appointment.Status.BOOKED) return;
        ap.setStatus(Appointment.Status.CANCELLED);
        activity.log(LOG, f.getId(), "Appointment cancelled", ap.getAppointmentNumber() + " on " + Dates.day(ap.getAppointmentDate()));
    }

    /** @param completed true when the patient was reviewed, false when the follow-up is given up */
    public void finish(Long followUpId, boolean completed, Map<String, Object> body) {
        FollowUp f = open(followUpId);
        if (completed) f.setOutcome(required(body, "outcome", "Outcome"));
        else {
            f.setClosedReason(required(body, "reason", "Reason"));
            giveBackSlot(f);
        }
        f.setStatus(completed ? "COMPLETED" : "CLOSED");
        f.setClosedBy(perm.currentName());
        f.setClosedAt(HisClock.now());
        activity.log(LOG, followUpId, completed ? "Completed" : "Closed without review", completed ? f.getOutcome() : f.getClosedReason());
        if (completed && str(body, "nextReviewOn") != null) nextReview(f, LocalDate.parse(str(body, "nextReviewOn")));
    }

    private void nextReview(FollowUp f, LocalDate due) {
        if (!due.isAfter(HisClock.today())) throw ApiException.badRequest("The next review has to be after today");
        FollowUp next = new FollowUp();
        next.setPatient(f.getPatient());
        next.setSource("MANUAL");
        next.setDoctor(f.getDoctor());
        next.setDepartment(f.getDepartment());
        next.setDueDate(due);
        next.setReason(f.getReason());
        next.setInstructions(f.getOutcome());
        save(next);
        activity.log(LOG, f.getId(), "Next review planned", next.getFollowUpNumber() + ", due " + Dates.day(due));
    }

    // ── Reading ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> worklist() {
        List<FollowUp> all = repo.findAllByOrderByDueDateAscIdAsc();
        Map<Long, List<FollowUpContact>> contacts = all.isEmpty() ? Map.of()
                : contactRepo.findByFollowUpIdInOrderByContactedAtDescIdDesc(all.stream().map(FollowUp::getId).toList()).stream()
                    .collect(Collectors.groupingBy(c -> c.getFollowUp().getId()));
        return all.stream().map(f -> {
            List<FollowUpContact> own = contacts.getOrDefault(f.getId(), List.of());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("followUp", f);
            row.put("state", state(f));
            row.put("attempts", own.size());
            row.put("lastContact", own.isEmpty() ? null : own.get(0));
            return row;
        }).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> view(Long id) {
        FollowUp f = find(id);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("followUp", f);
        out.put("state", state(f));
        out.put("contacts", contactRepo.findByFollowUpIdOrderByContactedAtDescIdDesc(id));
        out.put("summary", f.getAdmission() == null ? null : summaryRepo.findByAdmissionId(f.getAdmission().getId()).orElse(null));
        out.put("emergency", f.getEmergencyVisitId() == null ? null : emergencyRepo.findById(f.getEmergencyVisitId()).map(FollowUpService::emergency).orElse(null));
        out.put("timeline", activity.timeline(LOG, id));
        return out;
    }

    /** What became of the patient after this visit in the emergency department, or null when nobody has to call. */
    @Transactional(readOnly = true)
    public Map<String, Object> ofEmergency(Long visitId) {
        List<FollowUp> own = repo.findByEmergencyVisitIdOrderById(visitId);
        if (own.isEmpty()) return null;
        FollowUp f = own.get(own.size() - 1);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", f.getId());
        m.put("number", f.getFollowUpNumber());
        m.put("dueDate", f.getDueDate());
        m.put("state", state(f));
        return m;
    }

    private static Map<String, Object> emergency(EmergencyVisit v) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", v.getId());
        m.put("visitNumber", v.getVisitNumber());
        m.put("arrivedAt", v.getArrivedAt());
        m.put("closedAt", v.getClosedAt());
        m.put("outcome", v.getOutcome());
        m.put("complaint", v.getComplaint());
        m.put("diagnosis", v.getDiagnosis());
        m.put("icd10Code", v.getIcd10Code());
        m.put("summary", v.getSummary());
        m.put("advice", v.getAdvice());
        m.put("warningSigns", v.getWarningSigns());
        m.put("reviewOn", v.getReviewOn());
        m.put("reviewWith", v.getReviewWith());
        return m;
    }

    /** Where the follow-up stands today, taking the booked appointment into account. */
    private static String state(FollowUp f) {
        if (Set.of("COMPLETED", "CLOSED").contains(f.getStatus())) return f.getStatus();
        if ("BOOKED".equals(f.getStatus())) {
            Appointment ap = f.getAppointment();
            boolean lapsed = ap.getStatus() == Appointment.Status.BOOKED && ap.getAppointmentDate().isBefore(HisClock.today());
            return switch (ap.getStatus()) {
                case COMPLETED -> "VISITED";
                case CANCELLED, NO_SHOW -> "MISSED";
                default -> lapsed ? "MISSED" : "BOOKED";
            };
        }
        int days = f.getDueDate().compareTo(HisClock.today());
        return days < 0 ? "OVERDUE" : days == 0 ? "TODAY" : "UPCOMING";
    }

    private FollowUp find(Long id) { return repo.findById(id).orElseThrow(() -> ApiException.notFound("Follow-up")); }

    private FollowUp open(Long id) {
        FollowUp f = find(id);
        locks.patient(f.getPatient().getId(), f);
        if (Set.of("COMPLETED", "CLOSED").contains(f.getStatus())) throw ApiException.conflict("This follow-up is already closed");
        return f;
    }
}
