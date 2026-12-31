package com.joe.his.security;

import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.DoctorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.Optional;

/** Server-side check of the module permissions set in User Management, e.g. @PreAuthorize("@perm.has('BILLING_EDIT')"). */
@Component("perm")
@RequiredArgsConstructor
public class PermissionGuard {

    private final AppUserRepository userRepo;
    private final DoctorRepository doctorRepo;

    /** True when the signed-in user is an admin or holds any one of the given permissions. */
    public boolean has(String... anyOf) {
        return activeUser()
                .map(u -> u.getRole() == AppUser.Role.ADMIN || Arrays.stream(anyOf).anyMatch(u.getPermissions()::contains))
                .orElse(false);
    }

    public boolean isAdmin() { return has(); }

    /** Any account that is not blocked: for lists without patient data that most pages need, such as departments, doctors and wards. */
    public boolean signedIn() { return activeUser().isPresent(); }

    /** An admin, or a doctor with this permission: for what a doctor signs in a department where doctors otherwise only look. */
    public boolean doctorWith(String permission) { return isAdmin() || (isRole(AppUser.Role.DOCTOR) && has(permission)); }

    // ── What a user may read about a patient, on whichever page. The assistant tells them no more than this either. ──

    /** Name, number and contact details: everybody who works with patients. */
    public boolean seesPatients() {
        return has("PATIENTS_VIEW", "APPOINTMENTS_VIEW", "CHECKIN_VIEW", "TRIAGE_VIEW", "OPD_VIEW", "EMR_VIEW", "LAB_VIEW", "RADIOLOGY_VIEW", "PHARMACY_VIEW",
                "ADT_VIEW", "IPD_VIEW", "NURSING_VIEW", "OT_VIEW", "ICU_VIEW", "BILLING_VIEW", "INSURANCE_VIEW", "DISCHARGE_VIEW", "MRD_VIEW", "EMERGENCY_VIEW", "BLOODBANK_VIEW");
    }

    /** Allergies: everybody who treats patients, gives medicines or contrast medium. */
    public boolean seesAllergies() {
        return has("TRIAGE_VIEW", "OPD_VIEW", "EMR_VIEW", "RADIOLOGY_VIEW", "PHARMACY_VIEW", "IPD_VIEW", "NURSING_VIEW", "OT_VIEW", "ICU_VIEW", "EMERGENCY_EDIT");
    }

    public boolean seesAppointments() { return has("APPOINTMENTS_VIEW", "CHECKIN_VIEW", "TRIAGE_VIEW", "OPD_VIEW"); }

    public boolean seesVitals() { return has("TRIAGE_VIEW", "OPD_VIEW", "EMR_VIEW", "IPD_VIEW", "NURSING_VIEW", "EMERGENCY_EDIT"); }

    /** The illness and the treatment in the emergency department. The desk sees only who came and where the patient is. */
    public boolean treatsEmergency() { return has("EMERGENCY_EDIT", "EMR_VIEW"); }

    public boolean seesConsultations() { return has("OPD_VIEW", "EMR_VIEW"); }

    public boolean seesLabResults() { return has("LAB_VIEW", "OPD_VIEW", "EMR_VIEW", "EMERGENCY_EDIT"); }

    public boolean seesImaging() { return has("RADIOLOGY_VIEW", "OPD_VIEW", "EMR_VIEW", "EMERGENCY_EDIT"); }

    public Optional<AppUser> currentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? Optional.empty() : userRepo.findByUsername(auth.getName());
    }

    private Optional<AppUser> activeUser() { return currentUser().filter(u -> "ACTIVE".equals(u.getStatus())); }

    /** For what belongs to one person, such as messages: never take the id from the browser. */
    public Long currentId() { return currentUser().orElseThrow().getId(); }

    public boolean isRole(AppUser.Role... roles) {
        return currentUser().map(u -> Arrays.asList(roles).contains(u.getRole())).orElse(false);
    }

    /** The Staff Directory entry of the signed-in doctor, matched by email or full name as in OPD. */
    public Optional<Doctor> currentDoctor() {
        return currentUser().filter(u -> u.getRole() == AppUser.Role.DOCTOR).flatMap(u -> doctorRepo.findAll().stream()
                .filter(d -> isLoginOf(u, d)).findFirst());
    }

    public static boolean isLoginOf(AppUser u, Doctor d) {
        return (u.getEmail() != null && u.getEmail().equalsIgnoreCase(d.getEmail()))
                || (u.getFirstName().equalsIgnoreCase(d.getFirstName()) && u.getLastName().equalsIgnoreCase(d.getLastName()));
    }

    /** Display name written on receipts, clearances and other signed steps. */
    public String currentName() {
        return currentUser().map(u -> (u.getFirstName() + " " + u.getLastName()).trim()).orElse("system");
    }
}
