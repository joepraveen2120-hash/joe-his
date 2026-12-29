package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.joe.his.repository.PatientRepository;
import com.joe.his.service.Locks;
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
        SecurityContext caller = SecurityContextHolder.getContext();
        DemoRun run = new DemoRun(now, file("masters"), caller.getAuthentication().getName());
        HisClock.at(now.minusDays(HISTORY_DAYS), () -> masters.create(run, passwords.encode(password)));

        outpatients.plan(run, file("outpatients"));
        JsonNode current = file("inpatients-now");
        for (JsonNode stay : file("inpatients-past")) inpatients.plan(run, withFullPatient(stay, current), true);
        for (JsonNode stay : current) inpatients.plan(run, stay, false);
        stores.plan(run);
        try {
            for (DemoRun.Event e = run.nextEvent(); e != null; e = run.nextEvent()) play(e);
        } finally {
            SecurityContextHolder.setContext(caller);
        }
        stores.finish(run);
        return result(run);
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
                {"icuStays", "IcuStay"}, {"dischargeCases", "DischargeCase"}, {"medicalRecordFiles", "MedicalRecordFile"}, {"followUps", "FollowUp"}, {"referrals", "Referral"}})
            out.put(count[0], em.createQuery("SELECT COUNT(x) FROM " + count[1] + " x", Long.class).getSingleResult());
        out.put("imageSets", images.add(run.now));
        List<String> logins = new ArrayList<>();
        run.masters.get("staff").forEach(u -> logins.add(u.get(0).asText()));
        run.masters.get("doctors").forEach(d -> { if (run.knows("user", DemoRun.login(d.get(2).asText()))) logins.add(DemoRun.login(d.get(2).asText())); });
        out.put("logins", logins);
        return out;
    }
}
