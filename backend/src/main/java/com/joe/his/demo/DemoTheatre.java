package com.joe.his.demo;

import com.fasterxml.jackson.databind.JsonNode;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.ot.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Everything the OT module records for one operation: planning first, then the day of surgery. */
@Component
@RequiredArgsConstructor
class DemoTheatre {

    private static final String SCRUB = "Nurse Jincy Paul", CIRCULATING = "Nurse Vinod Raj", COORDINATOR = "Nurse Asha Kiran";

    private final DemoStore store;

    void plan(DemoRun run, DemoStay s) {
        JsonNode ot = s.c.get("ot");
        LocalDateTime at = s.on(ot.get("at").asText());
        LocalDateTime evening = at.toLocalDate().minusDays(1).atTime(17, 0), afterAdmission = s.in.plusMinutes(70);
        // Emergencies are planned on the spot, everything else the evening before
        LocalDateTime planned = evening.isAfter(afterAdmission) ? evening : afterAdmission.isBefore(at.minusMinutes(50)) ? afterAdmission : at.minusMinutes(50);
        run.at(planned, DemoRun.login(ot.get("surgeon").asText()), s.name + ": plan surgery", () -> prepare(run, s, ot, at, planned));
        if (!ot.has("stage"))
            run.at(at.plusMinutes(ot.get("minutes").asInt() + 70), DemoRun.login(ot.get("surgeon").asText()), s.name + ": surgery", () -> operate(run, s, ot, at));
    }

    private String doctor(DemoRun run, JsonNode ot, String role) { return store.doctorName(run.id("doctor", ot.get(role).asText())); }

    private void prepare(DemoRun run, DemoStay s, JsonNode ot, LocalDateTime at, LocalDateTime now) {
        Admission a = store.find(Admission.class, s.admissionId);
        String surgeon = doctor(run, ot, "surgeon"), anaesthetist = doctor(run, ot, "anaesthetist"), procedure = ot.get("procedure").asText(), room = ot.get("room").asText();
        LocalDate today = now.toLocalDate();
        JsonNode v = s.c.get("vitals").get(1), contact = s.c.get("p").path("contact");
        boolean done = !ot.has("stage"), child = s.c.get("p").path("age").asInt(30) < 18;
        String asa = ot.get("asa").asText(), kind = ot.get("anaesthesia").asText();
        String allergies = Row.list(s.c.get("p").path("allergies")).stream().map(r -> r.text(0)).reduce((x, y) -> x + ", " + y).orElse("None known");

        store.save(new OtSurgeryRequest(), "admission", a, "requestNumber", run.number("OTR", today, 4), "proposedProcedure", procedure, "surgeryType", ot.get("type").asText(),
                "requestingDoctor", surgeon, "surgeonName", surgeon, "anesthesiologistName", anaesthetist, "priority", ot.get("priority").asText(), "requestDate", today,
                "specialRequirements", ot.path("postOp").asText(null), "status", "SCHEDULED");
        store.save(new OtSchedule(), "admission", a, "otCoordinator", COORDINATOR, "requestedDate", today, "scheduledDate", at.toLocalDate(), "otRoom", room,
                "scheduledTime", at.toLocalTime().toString(), "surgeonName", surgeon, "anesthesiologistName", anaesthetist, "scrubNurse", SCRUB, "circulatingNurse", CIRCULATING,
                "otType", ot.get("otType").asText(), "estimatedDurationMinutes", ot.get("minutes").asInt(), "priority", ot.get("priority").asText(), "status", "SCHEDULED",
                "otAvailabilityConfirmed", true, "surgeonAvailabilityConfirmed", true, "anesthetistAvailabilityConfirmed", true, "equipmentAvailabilityConfirmed", true,
                "implantAvailabilityConfirmed", ot.has("implants") ? true : null);
        store.save(new OtBooking(), "admission", a, "otRoom", room, "tableNumber", "1", "startTime", at, "endTime", at.plusMinutes(ot.get("minutes").asInt()), "bookingDateTime", at,
                "surgeonName", surgeon, "anesthesiologistName", anaesthetist, "confirmedBy", COORDINATOR, "bookedBy", COORDINATOR, "status", "BOOKED", "bookingStatus", "CONFIRMED",
                "patientReadiness", "READY", "preOpChecklistDone", true, "consentObtained", true, "bloodArranged", !"I".equals(asa), "specialEquipmentReady", true);
        store.save(new OtPreOpAssessment(), "admission", a, "assessmentDate", today, "weight", s.c.get("weight").asDouble(), "temperature", v.get(4).asDouble(), "pulse", v.get(2).asInt(),
                "bloodPressure", v.get(0).asInt() + "/" + v.get(1).asInt(), "spo2", v.get(5).asInt(), "respiratoryRate", v.get(3).asInt(), "bloodGroup", s.c.get("p").path("blood").asText(null),
                "allergies", allergies, "diagnosis", s.c.get("dx").asText(), "labClearance", true, "radiologyClearance", true, "fastingConfirmed", true, "bloodAvailable", !"I".equals(asa),
                "assessedBy", anaesthetist, "conductedBy", anaesthetist, "asaGrade", asa, "airwayAssessment", "EASY", "mallampatiScore", "II", "mouthOpening", "ADEQUATE", "neckMobility", "FULL",
                "dentition", "NORMAL", "fitForAnesthesia", List.of("I", "II").contains(asa) ? "FIT" : "FIT_WITH_PRECAUTIONS", "previousAnesthesia", "None", "remarks", "Fit for the planned surgery");
        store.save(new OtPreAnesthesia(), "admission", a, "anesthesiologist", anaesthetist, "asaClassification", asa, "airwayAssessment", "Easy airway", "previousAnesthesiaHistory", "None",
                "drugAllergies", allergies, "fastingStatus", "FASTED", "fastingDuration", "EMERGENCY".equals(ot.get("priority").asText()) ? 5 : 8, "anesthesiaPlan", label(kind) + " anaesthesia",
                "plannedAnesthesiaType", kind, "fitnessStatus", "FIT", "assessmentDate", today, "ivAccess", "PERIPHERAL", "ivAccessSite", "Left forearm, 18 G", "anticipatedDifficultAirway", false,
                "rapidSequenceInduction", "EMERGENCY".equals(ot.get("priority").asText()), "equipmentChecked", done, "machineChecked", done, "drugsChecked", done);
        store.save(new OtConsent(), "admission", a, "consentType", "SURGICAL", "consentDate", today, "consentObtainedBy", surgeon, "patientName", s.name,
                "guardianName", child ? contact.path(0).asText(null) : null, "signedBy", child ? contact.path(0).asText(null) : s.name, "relationship", child ? contact.path(1).asText(null) : "Self",
                "consentFor", procedure, "languageUsed", "ENGLISH", "witnessName", contact.path(0).asText("Mary George"), "risksExplained", true, "benefitsExplained", true,
                "alternativesExplained", true, "patientUnderstood", true, "patientSigned", !child, "guardianSigned", child, "witnessSigned", true, "interpreterRequired", false);
    }

    private void operate(DemoRun run, DemoStay s, JsonNode ot, LocalDateTime at) {
        Admission a = store.find(Admission.class, s.admissionId);
        String surgeon = doctor(run, ot, "surgeon"), assistant = doctor(run, ot, "assistant"), anaesthetist = doctor(run, ot, "anaesthetist"), procedure = ot.get("procedure").asText();
        String kind = ot.get("anaesthesia").asText(), destination = ot.get("destination").asText(), room = ot.get("room").asText(), ward = a.getWard().getWardName();
        boolean general = "GENERAL".equals(kind), sick = !"WARD".equals(destination);
        LocalDateTime end = at.plusMinutes(ot.get("minutes").asInt());
        JsonNode v = s.c.get("vitals").get(1);
        String drain = ot.path("drain").asText(null), specimen = ot.path("specimen").asText(null);
        String nurse = "Nurse " + run.nurse(at);

        store.save(new OtPatientPreparation(), "admission", a, "preparedBy", nurse, "preparedAt", at.minusMinutes(50), "completedBy", nurse, "completedTime", at.minusMinutes(45),
                "ivLineInserted", true, "siteMarked", true, "siteMarkingBy", surgeon, "skinPreparation", true, "skinPrepared", true, "antibioticsGiven", true, "jewelryRemoved", true,
                "nailPolishRemoved", true, "patientGownOn", true, "idBandVerified", true, "identificationBandVerified", true, "premedicationGiven", true, "patientWeighed", true, "bloodGroupVerified", true);
        store.save(new OtPatientShift(), "admission", a, "shiftDateTime", at.minusMinutes(30), "shiftTime", at.minusMinutes(30), "shiftedFrom", ward, "fromWard", ward, "toOtRoom", room,
                "shiftedBy", nurse, "escortedBy", nurse, "transportMode", "STRETCHER", "receivedBy", CIRCULATING, "patientCondition", sick ? "SERIOUS" : "STABLE",
                "oxygenAdministered", sick, "ivRunning", true, "monitorAttached", sick, "handoverGiven", true);
        store.save(new OtSafetyChecklist(), "admission", a, "checklistDate", at.toLocalDate(), "checklistTime", at.minusMinutes(5), "conductedBy", CIRCULATING, "briefingBy", CIRCULATING,
                "signInPatientIdentityConfirmed", true, "signInSiteMarked", true, "signInConsentConfirmed", true, "signInAnesthesiaMachineChecked", true, "signInPulseOximeter", true,
                "signInKnownAllergy", s.c.get("p").path("allergies").size() > 0, "signInDifficultAirway", false, "signInRiskOfBloodLoss", ot.get("bloodLoss").asInt() >= 500,
                "timeOutTeamIntroduced", true, "timeOutPatientNameConfirmed", true, "timeOutSiteConfirmed", true, "timeOutProcedureConfirmed", true, "timeOutAntibioticGiven", true,
                "timeOutEssentialImagingDisplayed", true, "timeOutSpecialConcerns", sick, "timeOutCompleted", true, "signOutProcedureRecorded", true, "signOutSpecimenLabeled", specimen != null,
                "signOutEquipmentCounted", true, "signOutPatientRecoveryAddressed", true);
        store.save(new OtAnesthesia(), "admission", a, "anesthesiaType", kind, "startTime", at.minusMinutes(15), "endTime", end.plusMinutes(10), "totalDuration", ot.get("minutes").asInt() + 25,
                "anesthesiologist", anaesthetist, "airwayDevice", general ? "ETT" : "MASK", "airwayManagement", general ? "ETT" : "MASK", "intubationAttempts", general ? 1 : null,
                "inductionAgent", general ? "Propofol" : "LOCAL".equals(kind) ? "Proparacaine drops" : "Bupivacaine 0.5% heavy", "inductionDose", general ? "2 mg/kg" : "LOCAL".equals(kind) ? "2 drops" : "3 mL",
                "maintenanceAgent", general ? "Sevoflurane" : null, "maintenanceDose", general ? "1 MAC" : null, "muscleRelaxant", general ? "Atracurium" : null,
                "muscleRelaxantDose", general ? "0.5 mg/kg" : null, "reversalAgent", general && !sick ? "Neostigmine with glycopyrrolate" : null, "complications", "None",
                "monitoringDetails", "ECG, SpO₂, blood pressure" + (general ? ", EtCO₂" : ""));
        store.save(new OtProcedure(), "admission", a, "procedureName", procedure, "primarySurgeon", surgeon, "surgeon", surgeon, "assistantSurgeon", assistant, "scrubNurse", SCRUB,
                "circulatingNurse", CIRCULATING, "anesthesiologist", anaesthetist, "startTime", at, "endTime", end, "skinIncisionTime", at.plusMinutes(5), "closureTime", end.minusMinutes(5),
                "approach", ot.get("approach").asText(), "position", ot.get("position").asText(), "diagnosisOnTable", s.c.get("dx").asText(), "intraOpFindings", ot.get("findings").asText(),
                "procedureDetails", ot.get("details").asText(), "bloodLossMl", ot.get("bloodLoss").asInt(), "fluidIn", 1000 + ot.get("bloodLoss").asInt(), "urineOutputMl", 250,
                "drainInserted", drain != null, "drainDetails", drain, "specimenSent", specimen != null, "specimenDetails", specimen, "electrocauteryUsed", !"LOCAL".equals(kind),
                "complications", "None", "procedureStatus", "COMPLETED", "outcome", "SUCCESSFUL", "patientConditionAtEnd", sick ? "GUARDED" : "STABLE");
        for (int i = 0; i < 2; i++)
            store.save(new OtRecovery(), "admission", a, "recordedAt", end.plusMinutes(15 + i * 25L), "bloodPressureSystolic", v.get(0).asInt() + 4 - i * 2, "bloodPressureDiastolic", v.get(1).asInt() + 2,
                    "pulse", v.get(2).asInt() + 8 - i * 4, "respiratoryRate", v.get(3).asInt(), "temperature", 36.4 + i * 0.2, "painScore", sick ? 0 : 3 - i, "spo2", v.get(5).asInt(),
                    "consciousness", sick ? "UNRESPONSIVE" : i == 0 ? "VERBAL" : "ALERT", "drainStatus", drain, "bleeding", "MINIMAL", "aldretteScore", sick ? 5 : 8 + i, "recordedBy", CIRCULATING);
        store.save(new OtPostAnesthesia(), "admission", a, "anesthesiologist", anaesthetist, "airwayStatus", sick ? "PROTECTED" : "PATENT", "consciousnessLevel", sick ? "SEDATED" : "ALERT",
                "painScore", sick ? 0 : 2, "nausea", false, "vomiting", false, "shivering", false, "hypotension", false, "desaturation", false, "decision", sick ? "FIT_FOR_ICU" : "FIT_FOR_WARD",
                "assessmentTime", end.plusMinutes(45));
        store.save(new OtReturnTransfer(), "admission", a, "destination", destination, "destinationDetail", sick ? "Medical ICU" : ward, "transferTime", end.plusMinutes(60),
                "transferredBy", CIRCULATING, "receivedBy", sick ? "Nurse " + DemoRun.icuNurse(end) : "Nurse " + run.nurse(end), "patientCondition", sick ? "GUARDED" : "STABLE");
        store.save(new OtOperativeNote(), "admission", a, "operationNote", ot.get("details").asText(), "findings", ot.get("findings").asText(), "procedurePerformed", procedure, "complications", "None",
                "bloodLossMl", ot.get("bloodLoss").asInt(), "specimenDetails", specimen, "postOpOrders", ot.path("postOp").asText(null), "completedBy", surgeon, "completedAt", end.plusMinutes(30));
        for (Row i : Row.list(ot.path("implants")))
            store.save(new OtImplantConsumable(), "admission", a, "itemName", i.text(0), "itemType", i.text(1), "quantity", i.whole(2), "unit", "Piece",
                    "manufacturer", "OrthoTech Implants India", "batchNumber", "LOT-" + run.between(10000, 99999), "serialNumber", "SN" + run.between(100000, 999999));
        JsonNode fees = ot.get("charges");
        double total = 0;
        for (JsonNode fee : fees) total += fee.asDouble();
        store.save(new OtBilling(), "admission", a, "billingDate", at.toLocalDate(), "otCharges", fees.get(0).asDouble(), "surgeonCharges", fees.get(1).asDouble(),
                "anesthesiologistCharges", fees.get(2).asDouble(), "consumableCharges", fees.get(3).asDouble(), "implantCharges", fees.get(4).asDouble(), "nursingCharges", fees.get(5).asDouble(),
                "miscCharges", 0.0, "totalAmount", total, "paymentStatus", "PENDING", "billedBy", COORDINATOR);
        store.find(OtSurgeryRequest.class, store.idBy(OtSurgeryRequest.class, "admission.id", s.admissionId)).setStatus("COMPLETED");
        store.find(OtSchedule.class, store.idBy(OtSchedule.class, "admission.id", s.admissionId)).setStatus("CONFIRMED");
    }

    private static String label(String code) { return code.charAt(0) + code.substring(1).toLowerCase(); }
}
