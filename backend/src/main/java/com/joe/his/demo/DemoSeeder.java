package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.joe.his.entity.billing.Bill;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.PatientRepository;
import com.joe.his.service.Locks;
import com.joe.his.service.billing.BillingService;
import com.joe.his.util.ApiException;
import com.joe.his.util.HisClock;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Fills an empty system with a multi-specialty hospital: about ten weeks of outpatients and inpatients up to this minute,
 * and the visits booked for the next days.
 * Every event goes through the same services as the screens, in the order and at the time it would have happened,
 * so beds, bills, claims, clearances and records agree with each other. All people and companies are fictional.
 */
@Service
@RequiredArgsConstructor
public class DemoSeeder {

    private static final int HISTORY_DAYS = 120;

    private final DemoMasters masters;
    private final DemoOutpatients outpatients;
    private final DemoInpatients inpatients;
    private final DemoStores stores;
    private final DemoImages images;
    private final DemoControls controls;
    private final DemoEmergency emergency;
    private final DemoBlood blood;
    private final BillingService billing;
    private final AppUserRepository users;
    private final PatientRepository patients;
    private final PasswordEncoder passwords;
    private final Locks locks;
    private final ObjectMapper json;
    private final EntityManager em;

    /** All or nothing: a problem in any event leaves the database as it was. */
    @Transactional
    public Map<String, Object> seed(String password, LocalDateTime now) {
        locks.task(3);
        if (patients.count() > 0)
            throw ApiException.conflict("There are already patients in this system. Demo data can only be added to an empty one.");
        DemoRun run = new DemoRun(now, file("masters"), SecurityContextHolder.getContext().getAuthentication().getName());
        HisClock.at(now.minusDays(HISTORY_DAYS), () -> masters.create(run, passwords.encode(password)));

        outpatients.plan(run, file("outpatients"));
        JsonNode current = file("inpatients-now");
        for (JsonNode stay : file("inpatients-past")) inpatients.plan(run, withFullPatient(stay, current), true);
        for (JsonNode stay : current) inpatients.plan(run, stay, false);
        stores.plan(run);
        play(run);
        stores.finish(run);
        controls.create(run.now);
        addModules(run.now, run.admin);
        return result(run);
    }

    // ── Modules that came later ───────────────────────────────────────────────

    /** True for a demo hospital whose emergency department or blood bank was never used. */
    @Transactional(readOnly = true)
    public boolean modulesAreEmpty() { return users.existsByEmailEndingWith(DemoMasters.EMAIL_DOMAIN) && (emergency.isEmpty() || blood.isEmpty()); }

    /** Fills the emergency department and the blood bank of a demo hospital that is there already. Everything else stays as it is. */
    @Transactional
    public Map<String, Object> addModules(LocalDateTime now) {
        locks.task(3);
        if (!users.existsByEmailEndingWith(DemoMasters.EMAIL_DOMAIN)) throw ApiException.conflict("Sample data can only be added to the demo hospital.");
        if (!modulesAreEmpty()) throw ApiException.conflict("There are records in the emergency department and in the blood bank already.");
        return addModules(now, SecurityContextHolder.getContext().getAuthentication().getName());
    }

    private Map<String, Object> addModules(LocalDateTime now, String admin) {
        DemoRun run = new DemoRun(now, file("masters"), admin);
        masters.find(run);
        JsonNode names = file("outpatients").get("walkinNames");
        Long lastScan = Objects.requireNonNullElse(em.createQuery("SELECT MAX(o.id) FROM RadiologyOrder o", Long.class).getSingleResult(), 0L);
        if (emergency.isEmpty()) emergency.plan(run, file("emergency"), names);
        if (blood.isEmpty()) blood.plan(run, file("blood"), names);
        play(run);
        // What was done before the stay and the blood belong on the bills that are still open
        for (Bill b : em.createQuery("SELECT b FROM Bill b WHERE b.stage = :open AND b.admission.dischargeDate IS NULL AND b.status <> 'CANCELLED' ORDER BY b.id", Bill.class).setParameter("open", BillingService.OPEN).getResultList()) billing.refresh(b.getId());
        em.flush();
        em.createQuery("UPDATE Notification n SET n.read = true WHERE n.createdAt < :yesterday AND n.linkType IN ('EMERGENCY', 'BLOODBANK')").setParameter("yesterday", now.minusDays(1)).executeUpdate();
        Map<String, Object> out = new LinkedHashMap<>();
        for (String[] count : new String[][] {{"emergencyVisits", "EmergencyVisit"}, {"bloodDonors", "BloodDonor"}, {"bloodUnits", "BloodUnit"}, {"bloodRequests", "BloodRequest"}})
            out.put(count[0], em.createQuery("SELECT COUNT(x) FROM " + count[1] + " x", Long.class).getSingleResult());
        out.put("imageSets", images.add(now, lastScan));
        return out;
    }

    /** Everything that was planned, in the order of time. Afterwards the caller is signed in again. */
    private void play(DemoRun run) {
        SecurityContext caller = SecurityContextHolder.getContext();
        try {
            for (DemoRun.Event e = run.nextEvent(); e != null; e = run.nextEvent()) play(e);
        } finally {
            SecurityContextHolder.setContext(caller);
        }
    }

    private void play(DemoRun.Event e) {
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(e.user(), null, List.of()));
        SecurityContextHolder.setContext(context);
        try {
            HisClock.at(e.at(), () -> {
                e.action().run();
                em.flush();
            });
        } catch (RuntimeException x) {
            throw new IllegalStateException("Demo event \"" + e.about() + "\" at " + e.at() + " failed: " + x.getMessage(), x);
        }
        em.clear();
    }

    /** Somebody who was here before and is in the hospital again is described only once in the files. */
    private static JsonNode withFullPatient(JsonNode stay, JsonNode current) {
        if (stay.get("p").path("same").asBoolean())
            for (JsonNode other : current)
                if (DemoPatients.key(other.get("p")).equals(DemoPatients.key(stay.get("p")))) ((ObjectNode) stay).set("p", other.get("p"));
        return stay;
    }

    private JsonNode file(String name) {
        try (var in = new ClassPathResource("demo/" + name + ".json").getInputStream()) {
            return json.readTree(in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private Map<String, Object> result(DemoRun run) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (String[] count : new String[][] {{"patients", "Patient"}, {"appointments", "Appointment"}, {"admissions", "Admission"}, {"bills", "Bill"}, {"insuranceCases", "InsuranceCase"},
                {"icuStays", "IcuStay"}, {"dischargeCases", "DischargeCase"}, {"medicalRecordFiles", "MedicalRecordFile"}, {"followUps", "FollowUp"}, {"referrals", "Referral"},
                {"emergencyVisits", "EmergencyVisit"}, {"bloodDonors", "BloodDonor"}, {"bloodRequests", "BloodRequest"}})
            out.put(count[0], em.createQuery("SELECT COUNT(x) FROM " + count[1] + " x", Long.class).getSingleResult());
        out.put("imageSets", images.add(run.now));
        List<String> logins = new ArrayList<>();
        run.masters.get("staff").forEach(u -> logins.add(u.get(0).asText()));
        run.masters.get("doctors").forEach(d -> { if (run.knows("user", DemoRun.login(d.get(2).asText()))) logins.add(DemoRun.login(d.get(2).asText())); });
        out.put("logins", logins);
        return out;
    }
}
