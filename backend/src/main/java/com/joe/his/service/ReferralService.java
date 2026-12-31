package com.joe.his.service;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.clinical.Referral;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.master.Doctor;
import com.joe.his.repository.*;
import com.joe.his.repository.clinical.ReferralRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static com.joe.his.util.BodyMapper.*;

/** Cross-specialty opinions: requested → accepted → answered. An answered referral is billed as a consultation. */
@Service
@RequiredArgsConstructor
@Transactional
public class ReferralService {

    private static final String LOG = "REFERRAL";

    private final ReferralRepository repo;
    private final PatientRepository patientRepo;
    private final AdmissionRepository admissionRepo;
    private final AppointmentRepository appointmentRepo;
    private final DoctorRepository doctorRepo;
    private final DepartmentRepository departmentRepo;
    private final Locks locks;
    private final ActivityService activity;
    private final NotificationService notifications;
    private final PermissionGuard perm;

    @Transactional(readOnly = true)
    public List<Referral> all() { return repo.findAllByOrderByIdDesc(); }

    public Referral request(Map<String, Object> body) {
        if (id(body, "patientId") == null) throw ApiException.badRequest("Choose a patient");
        Referral r = new Referral();
        r.setPatient(patientRepo.findById(id(body, "patientId")).orElseThrow(() -> ApiException.notFound("Patient")));
        if ("DECEASED".equals(r.getPatient().getStatus())) throw ApiException.conflict(People.name(r.getPatient()) + " has died, no opinion can be requested");
        if (id(body, "toDepartmentId") == null) throw ApiException.badRequest("Choose the specialty to ask");
        r.setToDepartment(departmentRepo.findById(id(body, "toDepartmentId")).orElseThrow(() -> ApiException.notFound("Department")));
        if (id(body, "toDoctorId") != null) {
            Doctor to = doctorRepo.findById(id(body, "toDoctorId")).orElseThrow(() -> ApiException.notFound("Doctor"));
            r.setToDoctor(inDepartment(to, r.getToDepartment()));
        }
        // Tie the opinion to the current visit, so it reaches the right bill
        Admission stay = admissionRepo.findByPatientIdOrderById(r.getPatient().getId()).stream().filter(Admission::isInHouse).findFirst().orElse(null);
        Appointment visit = stay != null ? null : appointmentRepo.findByPatientIdOrderById(r.getPatient().getId()).stream()
                .filter(a -> Set.of(Appointment.Status.CHECKED_IN, Appointment.Status.IN_PROGRESS, Appointment.Status.COMPLETED).contains(a.getStatus()))
                .max(java.util.Comparator.comparing(Appointment::getAppointmentDate).thenComparing(Appointment::getId)).orElse(null);
        r.setAdmission(stay);
        r.setAppointment(visit);
        Doctor from = perm.currentDoctor().orElse(stay != null ? stay.getDoctor() : visit != null ? visit.getDoctor() : null);
        r.setFromDoctor(from);
        r.setFromDepartment(from != null ? from.getDepartment() : null);
        String priority = str(body, "priority");
        r.setPriority(priority != null && Set.of("URGENT", "EMERGENCY").contains(priority) ? priority : "ROUTINE");
        r.setReason(required(body, "reason", "Question for the specialist"));
        r.setClinicalSummary(str(body, "clinicalSummary"));
        r.setRequestedBy(perm.currentName());
        r.setRequestedAt(HisClock.now());
        r.setReferralNumber(Numbers.temporary());
        repo.save(r);
        r.setReferralNumber(Numbers.of("REF", r.getId()));
        activity.log(LOG, r.getId(), "Opinion requested", r.getToDepartment().getName() + ": " + r.getReason());
        notifications.notifyDoctors("EMR", "REFERRAL_REQUESTED", r.getPriority().charAt(0) + r.getPriority().substring(1).toLowerCase() + " opinion requested from "
                + r.getToDepartment().getName() + " for " + People.name(r.getPatient()), r.getPatient().getId(), r.getToDoctor(), r.getToDepartment());
        return r;
    }

    public Referral accept(Long referralId, Map<String, Object> body) {
        Referral r = find(referralId);
        if (!"REQUESTED".equals(r.getStatus())) throw ApiException.conflict("This referral is already " + r.getStatus().toLowerCase());
        onlyDoctorOf(r.getToDepartment(), "accept this request");
        assignDoctor(r, body);
        r.setAcceptedBy(People.name(r.getToDoctor()));
        r.setAcceptedAt(HisClock.now());
        r.setStatus("ACCEPTED");
        activity.log(LOG, referralId, "Accepted", r.getAcceptedBy());
        return r;
    }

    public Referral respond(Long referralId, Map<String, Object> body) {
        Referral r = find(referralId);
        if (!Set.of("REQUESTED", "ACCEPTED").contains(r.getStatus())) throw ApiException.conflict("This referral is already " + r.getStatus().toLowerCase());
        onlyDoctorOf(r.getToDepartment(), "answer this request");
        if (r.getToDoctor() == null || id(body, "toDoctorId") != null) assignDoctor(r, body);
        r.setFindings(str(body, "findings"));
        r.setOpinion(required(body, "opinion", "Opinion"));
        r.setRecommendations(required(body, "recommendations", "Recommendations"));
        r.setReviewNeeded(bool(body, "reviewNeeded"));
        r.setRespondedBy(People.name(r.getToDoctor()));
        r.setRespondedAt(HisClock.now());
        if (r.getAcceptedAt() == null) { r.setAcceptedAt(r.getRespondedAt()); r.setAcceptedBy(r.getRespondedBy()); }
        r.setStatus("RESPONDED");
        activity.log(LOG, referralId, "Opinion given", r.getRespondedBy());
        notifications.notifyDoctors("EMR", "REFERRAL_RESPONDED", r.getToDepartment().getName() + " opinion ready for " + People.name(r.getPatient()), r.getPatient().getId(), r.getFromDoctor(), r.getFromDepartment());
        return r;
    }

    /** @param declined true when the specialty refuses, false when the requester withdraws it */
    public Referral stop(Long referralId, boolean declined, String reason) {
        Referral r = find(referralId);
        if (!Set.of("REQUESTED", "ACCEPTED").contains(r.getStatus())) throw ApiException.conflict("This referral is already " + r.getStatus().toLowerCase());
        onlyDoctorOf(declined ? r.getToDepartment() : r.getFromDepartment(), declined ? "decline this request" : "withdraw this request");
        r.setStatus(declined ? "DECLINED" : "CANCELLED");
        r.setDeclineReason(reason);
        activity.log(LOG, referralId, declined ? "Declined" : "Cancelled", reason);
        if (declined) notifications.notifyDoctors("EMR", "REFERRAL_DECLINED", r.getToDepartment().getName() + " declined the request for " + People.name(r.getPatient()) + ": " + reason, r.getPatient().getId(), r.getFromDoctor(), r.getFromDepartment());
        return r;
    }

    private void assignDoctor(Referral r, Map<String, Object> body) {
        Doctor d = id(body, "toDoctorId") != null ? doctorRepo.findById(id(body, "toDoctorId")).orElseThrow(() -> ApiException.notFound("Doctor"))
                : r.getToDoctor() != null ? r.getToDoctor() : perm.currentDoctor().orElse(null);
        if (d == null) throw ApiException.badRequest("Choose the consulting doctor");
        r.setToDoctor(inDepartment(d, r.getToDepartment()));
    }

    private static Doctor inDepartment(Doctor doctor, Department department) {
        if (doctor.getDepartment() == null || !doctor.getDepartment().getId().equals(department.getId())) throw ApiException.badRequest(People.name(doctor) + " is not in " + department.getName());
        return doctor;
    }

    /** Doctors act for their own department. Other staff with the permission may enter it for any doctor. */
    private void onlyDoctorOf(Department department, String what) {
        perm.currentDoctor().ifPresent(me -> {
            if (department != null && (me.getDepartment() == null || !me.getDepartment().getId().equals(department.getId())))
                throw ApiException.forbidden("Only a doctor of " + department.getName() + " can " + what);
        });
    }

    private Referral find(Long id) {
        Referral r = repo.findById(id).orElseThrow(() -> ApiException.notFound("Referral"));
        return locks.patient(r.getPatient().getId(), r);
    }
}
