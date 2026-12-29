package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.joe.his.entity.Notification;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.entity.pharmacy.PharmacyOrder;
import com.joe.his.entity.pharmacy.PharmacyOrderItem;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.RadiologyProcedureRepository;
import com.joe.his.util.HisClock;
import com.joe.his.util.People;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** Lab, radiology and pharmacy orders. Each one is as far along as the time since it was ordered allows. */
@Component
@RequiredArgsConstructor
class DemoOrders {

    record Item(String drug, String dose, String frequency, String route, String duration, String instructions, int quantity) {}

    private static final String TECHNICIAN = "Ravi Prakash";
    private static final Map<String, String[]> ROOMS = Map.of(
            "X-Ray", new String[] {"X-Ray Room 1", "Manoj Pillai"}, "CT Scan", new String[] {"CT Suite", "Deepak Rane"},
            "MRI", new String[] {"MRI Suite", "Deepak Rane"}, "Ultrasound", new String[] {"USG Room 1", "Shilpa Menon"});

    private final DemoStore store;
    private final RadiologyProcedureRepository procedures;

    // ── Laboratory ────────────────────────────────────────────────────────────

    /** @param result null while the sample is still being processed */
    void lab(DemoRun run, Long patientId, Long doctorId, String test, String result, String critical, String insurer, String priority) {
        JsonNode master = run.masters.get("labTests").get(test);
        LocalDateTime ordered = HisClock.now();
        String pathologist = store.doctorName(run.id("doctor", "Das"));
        LabOrder o = new LabOrder();
        o.setStatus(LabOrder.Status.COLLECTION_PENDING);
        String number = run.number("LAB", ordered.toLocalDate(), 4), specimen = number.replace("LAB-", "SPEC-");
        store.save(o, "orderNumber", number, "patient", store.ref(Patient.class, patientId), "doctor", store.ref(Doctor.class, doctorId),
                "testCategory", master.get(0).asText(), "testName", test, "priority", priority, "billingType", insurer != null ? "INSURANCE" : "CASH",
                "insuranceProvider", insurer, "authorizationCode", insurer != null ? "AUTH" + run.between(100000, 999999) : null, "sampleType", master.get(1).asText());

        LocalDateTime collected = ordered.plusMinutes(run.between(8, 18)), received = collected.plusMinutes(run.between(8, 15));
        if (collected.isAfter(run.now)) return;
        o.setCollectedBy(run.nurse(collected));
        o.setCollectionDate(collected);
        o.setBarcode(specimen);
        o.setSpecimenNumber(specimen);
        o.setStatus(LabOrder.Status.COLLECTED);
        if (received.isAfter(run.now)) return;
        o.setReceivedBy(TECHNICIAN);
        o.setReceivedAt(received);
        o.setSampleCondition("ACCEPTABLE");
        o.setStatus(LabOrder.Status.RECEIVED);
        o.setAnalyzerUsed(test.contains("Culture") ? "Automated culture system" : "Haematology".equals(master.get(0).asText()) ? "Cell counter" : "Chemistry analyzer");

        LocalDateTime entered = test.contains("Culture") ? received.plusHours(26) : received.plusMinutes(run.between(35, 70));
        if (result == null || entered.isAfter(run.now)) return;
        o.setResult(result);
        o.setUnit(master.get(2).asText());
        o.setReferenceRange(master.get(3).asText());
        o.setResultEnteredAt(entered);
        o.setTechnician(TECHNICIAN);
        o.setIsCritical(critical != null);
        o.setCriticalMessage(critical);
        o.setStatus(LabOrder.Status.RESULT_ENTERED);
        LocalDateTime verified = entered.plusMinutes(8), validated = verified.plusMinutes(12), released = validated.plusMinutes(6);
        if (verified.isAfter(run.now)) return;
        o.setTechVerifiedAt(verified);
        o.setTechNotes("Quality control passed");
        o.setStatus(LabOrder.Status.VERIFIED);
        if (verified.isAfter(run.now.minusHours(12))) tellDoctor(run, o, doctorId, verified);
        if (validated.isAfter(run.now)) return;
        o.setPathologist(pathologist);
        o.setValidationNotes("Result agrees with the clinical picture");
        o.setMedValidatedAt(validated);
        o.setStatus(LabOrder.Status.VALIDATED);
        if (released.isAfter(run.now)) return;
        o.setApprovedBy(pathologist);
        o.setApprovedAt(released.minusMinutes(2));
        o.setReleasedAt(released);
        o.setStatus(LabOrder.Status.RELEASED);
        LocalDateTime seen = released.plusMinutes(critical != null ? 9 : 45);
        if (seen.isAfter(run.now)) return;
        o.setDoctorReviewedAt(seen);
        if (critical != null) {
            o.setCriticalAcknowledgedBy(store.doctorName(doctorId));
            o.setCriticalAcknowledgedAt(seen);
        }
    }

    private void tellDoctor(DemoRun run, LabOrder o, Long doctorId, LocalDateTime at) {
        Doctor d = store.find(Doctor.class, doctorId);
        String login = DemoRun.login(d.getLastName());
        if (run.knows("user", login))
            store.save(new Notification(), "recipientUserId", run.id("user", login), "type", "LAB_RESULT_VERIFIED", "createdAt", at,
                    "message", "Lab result verified for " + People.name(store.find(Patient.class, o.getPatient().getId())) + " — " + o.getTestName()
                            + ". Verified by " + TECHNICIAN + ". Please review.", "linkType", "LAB_ORDER", "linkId", o.getId());
    }

    // ── Radiology ─────────────────────────────────────────────────────────────

    void scan(DemoRun run, Long patientId, Long doctorId, String procedure, String findings, String impression, String history, String priority) {
        LocalDateTime ordered = HisClock.now();
        String modality = procedures.findAll().stream().filter(p -> p.getProcedureName().equals(procedure)).findFirst()
                .orElseThrow(() -> new IllegalStateException("Unknown radiology procedure: " + procedure)).getModality();
        boolean echo = procedure.startsWith("Echo");
        String[] place = echo ? new String[] {"Echo Lab", "Shilpa Menon"} : ROOMS.getOrDefault(modality, new String[] {"Radiology Room 1", "Manoj Pillai"});
        String radiologist = store.doctorName(run.id("doctor", "Joshi"));
        RadiologyOrder o = store.save(new RadiologyOrder(), "orderNumber", run.number("RAD", ordered.toLocalDate(), 4),
                "patient", store.ref(Patient.class, patientId), "referringDoctor", store.ref(Doctor.class, doctorId),
                "radiologist", store.ref(Doctor.class, run.id("doctor", "Joshi")), "modality", modality, "procedure", procedure,
                "clinicalHistory", history, "priority", priority, "status", RadiologyOrder.Status.ORDERED);

        LocalDateTime scheduled = ordered.plusMinutes(run.between(20, 40)), reported = scheduled.plusMinutes(run.between(35, 60)), approved = reported.plusMinutes(18);
        if (ordered.plusMinutes(6).isAfter(run.now)) return;
        o.setScheduledAt(scheduled);
        o.setRoom(place[0]);
        o.setTechnician(place[1]);
        o.setStatus(RadiologyOrder.Status.SCHEDULED);
        if (scheduled.isAfter(run.now)) return;
        o.setStatus(RadiologyOrder.Status.IN_PROGRESS);
        if (findings == null || reported.isAfter(run.now)) return;
        o.setFindings(findings);
        o.setImpression(impression);
        o.setRecommendation("Correlate with the clinical findings.");
        o.setStatus(RadiologyOrder.Status.REPORTED);
        if (approved.isAfter(run.now)) return;
        o.setVerifiedBy(radiologist);
        o.setVerifiedAt(reported.plusMinutes(8));
        o.setApprovedBy(radiologist);
        o.setApprovedAt(approved);
        o.setStatus(approved.plusMinutes(40).isAfter(run.now) ? RadiologyOrder.Status.APPROVED : RadiologyOrder.Status.DELIVERED);
    }

    // ── Pharmacy ──────────────────────────────────────────────────────────────

    /** Sends a prescription to the pharmacy and plans when it is dispensed. */
    void prescribe(DemoRun run, Long patientId, Long doctorId, String consultationId, String notes, List<Item> items, int minutesUntilDispensed) {
        if (items.isEmpty()) return;
        PharmacyOrder o = new PharmacyOrder();
        for (Item i : items) {
            DemoRun.Drug drug = run.drugs.get(i.drug());
            if (drug == null) throw new IllegalStateException("Unknown medicine: " + i.drug());
            PharmacyOrderItem line = new PharmacyOrderItem();
            line.setOrder(o);
            line.setMedicine(store.ref(Medicine.class, drug.id()));
            line.setMedicineName(drug.name());
            line.setDose(i.dose() != null ? i.dose() : drug.strength());
            line.setFrequency(i.frequency());
            line.setRoute(i.route());
            line.setDuration(i.duration());
            line.setInstructions(i.instructions());
            line.setQuantityPrescribed(i.quantity());
            o.getItems().add(line);
        }
        store.save(o, "orderNumber", run.number("RX", HisClock.today(), 4), "patient", store.ref(Patient.class, patientId),
                "doctor", store.ref(Doctor.class, doctorId), "consultationId", consultationId, "notes", notes, "status", PharmacyOrder.Status.PENDING);
        run.at(HisClock.now().plusMinutes(minutesUntilDispensed), DemoRun.PHARMACY, "dispense " + o.getOrderNumber(), () -> dispense(run, o.getId()));
    }

    private void dispense(DemoRun run, Long orderId) {
        PharmacyOrder o = store.find(PharmacyOrder.class, orderId);
        AppUser pharmacist = store.find(AppUser.class, run.id("user", DemoRun.PHARMACY));
        BigDecimal total = BigDecimal.ZERO;
        for (PharmacyOrderItem i : o.getItems()) {
            Medicine m = i.getMedicine();
            i.setQuantityDispensed(i.getQuantityPrescribed());
            i.setBatchNumber(m.getBatchNumber());
            i.setUnitPrice(m.getSellingPrice() != null ? m.getSellingPrice() : m.getUnitPrice());
            i.setLineTotal(i.getUnitPrice().multiply(BigDecimal.valueOf(i.getQuantityDispensed())));
            m.setStock(Math.max(0, m.getStock() - i.getQuantityDispensed()));
            total = total.add(i.getLineTotal());
        }
        o.setVerifiedBy(pharmacist.getFirstName() + " " + pharmacist.getLastName());
        o.setVerifiedAt(HisClock.now().minusMinutes(5));
        o.setDispensedBy(o.getVerifiedBy());
        o.setDispensedAt(HisClock.now());
        o.setTotalAmount(total);
        o.setStatus(PharmacyOrder.Status.DISPENSED);
    }

    /** Tablets are counted, a bottle, inhaler, tube or insulin vial is one unit. */
    static int units(DemoRun run, String drug, int doses) {
        DemoRun.Drug d = run.drugs.get(drug);
        if (d == null) throw new IllegalStateException("Unknown medicine: " + drug);
        String form = d.form() == null ? "" : d.form().toLowerCase();
        boolean counted = form.contains("tablet") || form.contains("capsule") || form.contains("injection") || form.contains("infusion") || form.contains("sachet");
        return counted && !drug.startsWith("INSULIN") ? Math.max(1, doses) : 1;
    }
}
