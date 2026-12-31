package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.joe.his.entity.billing.Bill;
import com.joe.his.entity.patient.Patient;
import com.joe.his.repository.PatientRepository;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.billing.BillingService;
import com.joe.his.util.People;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/** New people for the emergency department and the blood bank, with names that nobody in the hospital has yet. */
@Component
@RequiredArgsConstructor
class DemoPeople {

    private static final List<String> AREAS = List.of("Rajajinagar", "Hebbal", "Banashankari", "Marathahalli", "Whitefield", "Kengeri", "Jayanagar", "Yelahanka", "Basavanagudi");
    /** Behind the numbers that the first demo data uses. */
    private static final int PHONES = 60000;

    private final PatientRepository patients;
    private final RecordNumbers numbers;
    private final BillingService billing;
    private final EntityManager em;
    private final ObjectMapper json;

    /** The names that are taken. */
    Set<String> names() { return patients.findAll().stream().map(People::name).collect(Collectors.toSet()); }

    ObjectNode invent(DemoRun run, JsonNode pool, Set<String> used, boolean female, int age) {
        boolean child = age < 14;
        JsonNode first = pool.get(female ? (child ? "girls" : "female") : child ? "boys" : "male"), last = pool.get("last");
        String name, family;
        int tries = 0;
        do {
            name = first.get(run.random.nextInt(first.size())).asText();
            family = last.get(run.random.nextInt(last.size())).asText();
            if (++tries > 400) family = family + " " + (char) ('A' + run.random.nextInt(26));
        } while (!used.add(name + " " + family));
        String contact = run.oneOf("Suma", "Raghav", "Lata", "Vijay");
        boolean woman = contact.equals("Suma") || contact.equals("Lata");
        String kin = child ? woman ? "mother" : "father" : woman != female && run.chance(60) ? woman ? "wife" : "husband" : woman ? "sister" : "brother";
        return json.createObjectNode().put("first", name).put("last", family).put("gender", female ? "FEMALE" : "MALE").put("age", age)
                .put("blood", run.oneOf("O+", "B+", "A+", "O+", "B+", "AB+")).put("area", run.oneOf(AREAS))
                .put("contact", contact + " " + family + ", " + kin);
    }

    static LocalDate born(DemoRun run, JsonNode who) { return run.now.toLocalDate().minusYears(who.get("age").asInt()).minusDays(run.between(3, 330)); }

    static String phone(DemoRun run) { return String.format("90000%05d", PHONES + run.next("phone")); }

    /** Address and family, as the reception would ask for them. */
    void complete(DemoRun run, Patient p, JsonNode who) {
        int age = who.get("age").asInt();
        boolean female = "FEMALE".equals(p.getGender());
        p.setTitle(age < 14 ? (female ? "Ms" : "Master") : female ? "Mrs" : "Mr");
        p.setBloodGroup(who.path("blood").asText(null));
        p.setNationality("Indian");
        p.setMaritalStatus(age < 23 ? "SINGLE" : "MARRIED");
        p.setAddressLine1(run.between(1, 180) + ", " + who.path("area").asText("Hebbal"));
        p.setCity("Bengaluru");
        p.setState("Karnataka");
        p.setCountry("India");
        String[] contact = who.path("contact").asText("").split(", ");
        if (contact.length < 2) return;
        p.setEmergencyContactName(contact[0]);
        p.setEmergencyContactRelationship(Character.toUpperCase(contact[1].charAt(0)) + contact[1].substring(1));
        p.setEmergencyContactPhone(phone(run));
    }

    Patient register(DemoRun run, String name, JsonNode who) {
        Patient p = new Patient();
        p.setFirstName(name.substring(0, name.indexOf(' ')));
        p.setLastName(name.substring(name.indexOf(' ') + 1));
        p.setGender(who.get("gender").asText());
        p.setDateOfBirth(born(run, who));
        p.setPhone(phone(run));
        p.setStatus("ACTIVE");
        complete(run, p, who);
        return numbers.save(RecordNumbers.Kind.PATIENT, p, Patient::setMrn, patients);
    }

    /** By name. Several people may have it, then the newest record counts. */
    Patient find(String name) {
        List<Patient> found = em.createQuery("SELECT p FROM Patient p WHERE CONCAT(p.firstName, ' ', p.lastName) = :name AND p.status = 'ACTIVE' ORDER BY p.id DESC", Patient.class).setParameter("name", name).setMaxResults(1).getResultList();
        return found.isEmpty() ? null : found.get(0);
    }

    /** Somebody without a bed pays before going home. A bill with a charge that has no price stays open. */
    void pay(DemoRun run, Long patientId) {
        Bill bill = billing.openWalkIn(patientId);
        Long unpriced = em.createQuery("SELECT COUNT(i) FROM BillItem i WHERE i.bill.id = :bill AND i.priceConfirmed = false", Long.class).setParameter("bill", bill.getId()).getSingleResult();
        if (unpriced > 0 || bill.getPatientBalance().signum() <= 0) return;
        String mode = run.oneOf("UPI", "UPI", "CASH", "CARD");
        billing.collect(bill.getId(), Row.body("amount", bill.getPatientBalance(), "mode", mode, "reference", "CASH".equals(mode) ? null : run.transactionNumber()));
    }
}
