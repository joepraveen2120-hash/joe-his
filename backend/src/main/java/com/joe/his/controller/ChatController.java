package com.joe.his.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.joe.his.entity.ChatMessage;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.clinical.Consultation;
import com.joe.his.entity.clinical.Vitals;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.*;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.Bookings;
import com.joe.his.service.CheckInService;
import com.joe.his.service.RecordNumbers;
import com.joe.his.service.lab.LabCatalogue;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.SdkBytes;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.bedrockruntime.BedrockRuntimeClient;
import software.amazon.awssdk.services.bedrockruntime.model.InvokeModelRequest;
import software.amazon.awssdk.services.bedrockruntime.model.InvokeModelResponse;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/chat")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class ChatController {

    private final ChatMessageRepository    chatRepo;
    private final PatientRepository        patientRepo;
    private final LabOrderRepository       labRepo;
    private final AppointmentRepository    appointmentRepo;
    private final RadiologyOrderRepository radiologyRepo;
    private final ConsultationRepository   consultationRepo;
    private final VitalsRepository         vitalsRepo;
    private final DoctorRepository         doctorRepo;
    private final PermissionGuard          perm;
    private final RecordNumbers numbers;
    private final Bookings bookings;
    private final CheckInService checkIns;
    private final LabCatalogue catalogue;

    @Value("${aws.accessKeyId}")     private String accessKeyId;
    @Value("${aws.secretAccessKey}") private String secretAccessKey;
    @Value("${aws.region}")          private String region;
    @Value("${aws.bedrock.modelId}") private String modelId;

    private final ObjectMapper objectMapper;

    // ── GET history ───────────────────────────────────────────
    @GetMapping("/history")
    public List<ChatMessage> history() {
        return chatRepo.findByUserIdOrderByCreatedAtAsc(perm.currentId());
    }

    // ── DELETE clear history ──────────────────────────────────
    @DeleteMapping("/history")
    @Transactional
    public ResponseEntity<?> clear() {
        chatRepo.deleteByUserId(perm.currentId());
        return ResponseEntity.ok(Map.of("cleared", true));
    }

    // ── POST send message ─────────────────────────────────────
    @PostMapping("/send")
    public ResponseEntity<?> send(@RequestBody Map<String, Object> body) {
        Long userId = perm.currentId();
        String userMessage = body.get("message") != null ? body.get("message").toString().trim() : null;

        if (userMessage == null || userMessage.isBlank())
            return ResponseEntity.badRequest().body(Map.of("error", "message is required"));

        // Save user message
        chatRepo.save(ChatMessage.builder()
                .userId(userId).role("user").content(userMessage).build());

        // ── Try action handlers first ─────────────────────────
        String lower = userMessage.toLowerCase();

        // Load recent history to detect in-progress booking conversations
        List<ChatMessage> allHistory = chatRepo.findByUserIdOrderByCreatedAtAsc(userId);
        // Last assistant message (before the one we just saved)
        String lastAssistant = allHistory.stream()
                .filter(m -> "assistant".equals(m.getRole()))
                .reduce((a, b) -> b)  // last
                .map(ChatMessage::getContent).orElse("");

        boolean bookingInProgress = lastAssistant.contains("book the appointment") ||
                lastAssistant.contains("Which doctor?") ||
                lastAssistant.contains("What date") ||
                lastAssistant.contains("What time") ||
                lastAssistant.contains("Almost there!") ||
                lastAssistant.contains("Please specify the doctor") ||
                lastAssistant.contains("Available doctors") ||
                lastAssistant.contains("should I book");

        boolean registrationInProgress = lastAssistant.contains("patient's date of birth") ||
                lastAssistant.contains("patient's gender") ||
                lastAssistant.contains("patient's phone") ||
                lastAssistant.contains("full name") && lastAssistant.contains("register");

        // ── Route to action handler with permission check ─────
        String permErr;

        // DELETE patient
        if (lower.matches(".*\\b(delete|remove|deactivate|disable)\\b.*\\bpatient\\b.*")) {
            permErr = checkPerm("PATIENTS_DELETE");
            String reply = permErr != null ? permErr : handleDeletePatient(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // UPDATE patient
        if (lower.matches(".*\\b(edit|update|change|modify|rename|correct)\\b.*\\b(patient|name|gender|phone|email|dob|address)\\b.*") ||
            lower.matches(".*\\bpatient\\b.*\\b(edit|update|change|modify)\\b.*")) {
            permErr = checkPerm("PATIENTS_EDIT");
            String reply = permErr != null ? permErr : handleUpdatePatient(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // REGISTER patient
        if (lower.matches(".*\\b(register|add|create|new)\\b.*\\b(patient|patient record)\\b.*") ||
            lower.matches(".*\\bnew patient\\b.*") || registrationInProgress) {
            permErr = checkPerm("PATIENTS_CREATE");
            String fullContext = registrationInProgress && !lower.matches(".*\\bnew patient\\b.*")
                ? reconstructRegistrationContext(allHistory, userMessage) : userMessage;
            String reply = permErr != null ? permErr : handleRegisterPatient(fullContext);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // CANCEL appointment
        if (lower.matches(".*\\b(cancel|delete|remove)\\b.*\\b(appointment|appt)\\b.*")) {
            permErr = checkPerm("APPOINTMENTS_DELETE");
            String reply = permErr != null ? permErr : handleCancelAppointment(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // BOOK appointment
        boolean freshBooking = lower.matches(".*\\b(book|schedule|create|make)\\b.*\\b(appointment|appt|visit|slot)\\b.*") ||
                               lower.matches(".*\\b(appointment|appt)\\b.*\\b(book|schedule|for|with)\\b.*");
        if (freshBooking || bookingInProgress) {
            permErr = checkPerm("APPOINTMENTS_CREATE");
            String fullContext = freshBooking ? userMessage : reconstructBookingContext(allHistory, userMessage);
            String reply = permErr != null ? permErr : handleBookAppointment(fullContext);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // CHECK-IN patient
        if (lower.matches(".*\\bcheck.?in\\b.*\\b(patient|mrn|him|her)\\b.*") ||
            lower.matches(".*\\b(patient|mrn)\\b.*\\bcheck.?in\\b.*")) {
            permErr = checkPerm("CHECKIN_EDIT", "CHECKIN_CREATE");
            String reply = permErr != null ? permErr : handleCheckInPatient(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // RECORD vitals / triage
        if (lower.matches(".*\\b(record|add|enter|take|update)\\b.*\\b(vital|vitals|bp|blood pressure|temperature|pulse|weight|height|spo2|oxygen)\\b.*")) {
            permErr = checkPerm("TRIAGE_CREATE", "TRIAGE_EDIT");
            String reply = permErr != null ? permErr : handleRecordVitals(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // ORDER lab test
        if (lower.matches(".*\\b(order|request|create|add)\\b.*\\b(lab|blood test|cbc|urine|culture|hba1c|lipid|thyroid|creatinine|bilirubin|ecg|x.ray)\\b.*") ||
            lower.matches(".*\\blab order\\b.*")) {
            permErr = checkPerm("LAB_CREATE");
            String reply = permErr != null ? permErr : handleCreateLabOrder(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // GENERATE prescription (OPD)
        if (lower.matches(".*\\b(generate|create|print|write|show)\\b.*\\b(prescription|rx)\\b.*") ||
            lower.matches(".*\\bprescription\\b.*\\b(for|patient|generate|create)\\b.*")) {
            permErr = checkPerm("OPD_CREATE");
            String reply = permErr != null ? permErr : handleGeneratePrescription(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // GENERATE discharge summary
        if (lower.matches(".*\\b(generate|create|print|write|show)\\b.*\\b(discharge|summary|discharge summary)\\b.*") ||
            lower.matches(".*\\bdischarge summary\\b.*\\b(for|patient|generate|create)\\b.*")) {
            permErr = checkPerm("DISCHARGE_CREATE");
            String reply = permErr != null ? permErr : handleGenerateDischargeSummary(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // GENERATE lab report
        if (lower.matches(".*\\b(generate|create|write|produce)\\b.*\\b(lab|laboratory)\\b.*\\b(report|result|summary)\\b.*") ||
            lower.matches(".*\\blab report\\b.*\\b(generate|for|order|number)\\b.*")) {
            permErr = checkPerm("LAB_EDIT");
            String reply = permErr != null ? permErr : handleGenerateLabReport(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // GENERATE radiology report
        if (lower.matches(".*\\b(generate|create|write|produce)\\b.*\\b(radiology|xray|x-ray|mri|ct|scan|imaging)\\b.*\\b(report|impression|summary)\\b.*") ||
            lower.matches(".*\\bradiology report\\b.*\\b(generate|for|order|number)\\b.*")) {
            permErr = checkPerm("RADIOLOGY_EDIT");
            String reply = permErr != null ? permErr : handleGenerateRadiologyReport(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // ── General Q&A via Bedrock ───────────────────────────
        String context = buildContext(userMessage);
        List<ChatMessage> history = chatRepo.findByUserIdOrderByCreatedAtAsc(userId);
        List<ChatMessage> priorHistory = history.size() > 0
                ? history.subList(0, history.size() - 1) : history;

        List<Map<String, String>> messages = new ArrayList<>();
        int start = Math.max(0, priorHistory.size() - 18);
        String lastRole = null;
        for (int i = start; i < priorHistory.size(); i++) {
            ChatMessage m = priorHistory.get(i);
            if (m.getRole().equals(lastRole)) continue;
            messages.add(Map.of("role", m.getRole(), "content", m.getContent()));
            lastRole = m.getRole();
        }
        if ("user".equals(lastRole)) messages.remove(messages.size() - 1);
        messages.add(Map.of("role", "user", "content", userMessage));

        try {
            String reply = callBedrock(buildSystemPrompt(context), messages);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        } catch (Exception e) {
            System.err.println("[CHAT ERROR] " + e.getClass().getSimpleName() + ": " + e.getMessage());
            e.printStackTrace();
            String errMsg = "I'm sorry, I encountered an error. Please try again.";
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(errMsg).build());
            return ResponseEntity.ok(Map.of("reply", errMsg));
        }
    }

    // ── Reconstruct full booking context from conversation history ──
    private String reconstructBookingContext(List<ChatMessage> history, String latestMessage) {
        // Find the MOST RECENT booking-trigger user message (scan from end backwards)
        // This ensures we don't bleed info from previous booking conversations
        int threadStart = -1;
        for (int i = history.size() - 1; i >= 0; i--) {
            ChatMessage m = history.get(i);
            if ("user".equals(m.getRole())) {
                String c = m.getContent().toLowerCase();
                if (c.contains("book") || c.contains("schedule") || c.contains("appointment")) {
                    threadStart = i;
                    break;
                }
            }
        }
        if (threadStart < 0) return latestMessage;

        // Concatenate only user messages from this thread's start to end
        StringBuilder combined = new StringBuilder();
        for (int i = threadStart; i < history.size(); i++) {
            ChatMessage m = history.get(i);
            if ("user".equals(m.getRole())) {
                combined.append(m.getContent()).append(" ");
            }
        }
        return combined.toString().trim();
    }

    // ── Permission check ──────────────────────────────────────
    /** The assistant may do no more than the user can do on the pages: any one of the permissions is enough. */
    private String checkPerm(String... anyOf) {
        if (perm.has(anyOf)) return null; // granted
        String action = anyOf[0].replace("_", " ").toLowerCase();
        return "❌ You don't have permission to **" + action + "**. Please contact your administrator to request access.";
    }

    // ── ACTION: Delete Patient (soft delete) ──────────────────
    private String handleDeletePatient(String message) {
        try {
            List<Patient> patients = searchPatientInText(message);
            if (patients.isEmpty()) return "Which patient should I delete? Please specify name or MRN.";
            Patient p = patients.get(0);
            p.setStatus("INACTIVE");
            patientRepo.save(p);
            return "🗑️ **Patient Deactivated**\n\n• **MRN:** " + p.getMrn() + "\n• **Name:** " + p.getFirstName() + " " + p.getLastName()
                + "\n\nThe patient record has been deactivated and will no longer appear in active lists. [NAV:/patients]";
        } catch (Exception e) {
            return "Could not delete patient: " + e.getMessage();
        }
    }

    // ── ACTION: Cancel Appointment ────────────────────────────
    private String handleCancelAppointment(String message) {
        try {
            // Try by appointment number first
            java.util.regex.Matcher apptNum = java.util.regex.Pattern
                .compile("\\bAPT-[\\w\\-]+\\b", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(message);
            if (apptNum.find()) {
                return appointmentRepo.findByAppointmentNumber(apptNum.group())
                    .map(a -> {
                        a.setStatus(Appointment.Status.CANCELLED);
                        appointmentRepo.save(a);
                        return "🚫 **Appointment Cancelled**\n\n• **Appointment #:** " + a.getAppointmentNumber()
                            + "\n• **Patient:** " + a.getPatient().getFirstName() + " " + a.getPatient().getLastName()
                            + "\n• **Date:** " + a.getAppointmentDate() + "\n\nThe appointment has been cancelled. [NAV:/appointments]";
                    }).orElse("Appointment number not found: " + apptNum.group());
            }
            // Try by patient name — cancel their next upcoming appointment
            List<Patient> patients = searchPatientInText(message);
            if (patients.isEmpty()) return "Please specify an appointment number (e.g. APT-20260624-0001) or patient name to cancel.";
            Patient patient = patients.get(0);
            List<Appointment> appts = appointmentRepo.findByPatientIdOrderById(patient.getId()).stream()
                .filter(a -> a.getStatus() == Appointment.Status.BOOKED)
                .sorted(java.util.Comparator.comparing(Appointment::getAppointmentDate))
                .toList();
            if (appts.isEmpty()) return "No upcoming booked appointments found for **" + patient.getFirstName() + " " + patient.getLastName() + "**.";
            Appointment a = appts.get(0);
            a.setStatus(Appointment.Status.CANCELLED);
            appointmentRepo.save(a);
            return "🚫 **Appointment Cancelled**\n\n• **Appointment #:** " + a.getAppointmentNumber()
                + "\n• **Patient:** " + patient.getFirstName() + " " + patient.getLastName()
                + "\n• **Date:** " + a.getAppointmentDate() + " at " + a.getAppointmentTime()
                + "\n\nThe appointment has been cancelled. [NAV:/appointments]";
        } catch (Exception e) {
            return "Could not cancel appointment: " + e.getMessage();
        }
    }

    // ── ACTION: Check-In Patient ──────────────────────────────
    private String handleCheckInPatient(String message) {
        try {
            List<Patient> patients = searchPatientInText(message);
            if (patients.isEmpty()) return "Which patient should I check in? Please specify name or MRN.";
            Patient patient = patients.get(0);
            LocalDate today = LocalDate.now();
            List<Appointment> todayAppts = appointmentRepo.findByPatientIdOrderById(patient.getId()).stream()
                .filter(a -> today.equals(a.getAppointmentDate()) && a.getStatus() == Appointment.Status.BOOKED)
                .toList();
            if (todayAppts.isEmpty()) return "No booked appointment found for **" + patient.getFirstName() + " " + patient.getLastName() + "** today.";
            Appointment appt = checkIns.checkIn(todayAppts.get(0).getId()).orElseThrow();
            return "✅ **Patient Checked In**\n\n• **Patient:** " + patient.getFirstName() + " " + patient.getLastName()
                + " (MRN: " + patient.getMrn() + ")\n• **Token #:** " + appt.getTokenNumber()
                + "\n• **Arrival Time:** " + appt.getArrivalTime()
                + "\n• **Doctor:** Dr. " + appt.getDoctor().getFirstName() + " " + appt.getDoctor().getLastName()
                + "\n\nPatient is now in the waiting queue. [NAV:/checkin]";
        } catch (Exception e) {
            return "Could not check in patient: " + e.getMessage();
        }
    }

    // ── ACTION: Record Vitals ─────────────────────────────────
    private String handleRecordVitals(String message) {
        try {
            List<Patient> patients = searchPatientInText(message);
            if (patients.isEmpty()) return "Which patient's vitals should I record? Please specify name or MRN.";
            Patient patient = patients.get(0);

            Vitals v = new Vitals();
            v.setPatient(patient);
            v.setRecordedAt(java.time.LocalDateTime.now());

            // BP: "120/80" or "BP 120/80"
            java.util.regex.Matcher bp = java.util.regex.Pattern.compile("(?:bp|blood pressure)[:\\s]*(\\d{2,3}/\\d{2,3})", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(message);
            if (!bp.find()) bp = java.util.regex.Pattern.compile("\\b(\\d{2,3}/\\d{2,3})\\b").matcher(message);
            if (bp.find()) v.setBloodPressure(bp.group(1));

            // Temperature
            java.util.regex.Matcher temp = java.util.regex.Pattern.compile("(?:temp|temperature)[:\\s]*(\\d{2,3}\\.?\\d*)\\s*(?:°?[CF]?)", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(message);
            if (temp.find()) v.setTemperature(new java.math.BigDecimal(temp.group(1)));

            // Pulse
            java.util.regex.Matcher pulse = java.util.regex.Pattern.compile("(?:pulse|hr|heart rate)[:\\s]*(\\d{2,3})", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(message);
            if (pulse.find()) v.setPulseRate(Integer.parseInt(pulse.group(1)));

            // SpO2
            java.util.regex.Matcher spo2 = java.util.regex.Pattern.compile("(?:spo2|oxygen|o2)[:\\s]*(\\d{2,3})", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(message);
            if (spo2.find()) v.setSpo2(Integer.parseInt(spo2.group(1)));

            // Weight
            java.util.regex.Matcher wt = java.util.regex.Pattern.compile("(?:weight|wt)[:\\s]*(\\d{2,3}\\.?\\d*)\\s*(?:kg)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(message);
            if (wt.find()) v.setWeight(new java.math.BigDecimal(wt.group(1)));

            // Height
            java.util.regex.Matcher ht = java.util.regex.Pattern.compile("(?:height|ht)[:\\s]*(\\d{2,3}\\.?\\d*)\\s*(?:cm)?", java.util.regex.Pattern.CASE_INSENSITIVE).matcher(message);
            if (ht.find()) v.setHeight(new java.math.BigDecimal(ht.group(1)));

            if (v.getBloodPressure() == null && v.getTemperature() == null && v.getPulseRate() == null) {
                return "Please include vitals values, e.g.:\n*Record vitals for John Michael — BP 120/80, temp 37.2, pulse 88, SpO2 98*";
            }
            vitalsRepo.save(v);

            StringBuilder sb = new StringBuilder("📋 **Vitals Recorded**\n\n• **Patient:** " + patient.getFirstName() + " " + patient.getLastName() + " (MRN: " + patient.getMrn() + ")\n");
            if (v.getBloodPressure() != null) sb.append("• **BP:** ").append(v.getBloodPressure()).append(" mmHg\n");
            if (v.getTemperature() != null) sb.append("• **Temperature:** ").append(v.getTemperature()).append(" °C\n");
            if (v.getPulseRate() != null) sb.append("• **Pulse:** ").append(v.getPulseRate()).append(" bpm\n");
            if (v.getSpo2() != null) sb.append("• **SpO2:** ").append(v.getSpo2()).append("%\n");
            if (v.getWeight() != null) sb.append("• **Weight:** ").append(v.getWeight()).append(" kg\n");
            if (v.getHeight() != null) sb.append("• **Height:** ").append(v.getHeight()).append(" cm\n");
            sb.append("\nVitals have been saved. [NAV:/triage]");
            return sb.toString();
        } catch (Exception e) {
            return "Could not record vitals: " + e.getMessage();
        }
    }

    // ── ACTION: Create Lab Order ──────────────────────────────
    private String handleCreateLabOrder(String message) {
        try {
            List<Patient> patients = searchPatientInText(message);
            if (patients.isEmpty()) return "Which patient should I create a lab order for? Please specify name or MRN.";
            Patient patient = patients.get(0);

            // Extract test name from message
            String[] testKeywords = {"CBC","Complete Blood Count","Blood Sugar","HbA1c","Lipid Profile","Thyroid","TSH","Creatinine","Urea","LFT","Liver Function","Urine","Culture","Bilirubin","Haemoglobin","Haemogram","ECG","X-Ray","VDRL","HIV","HBsAg","Widal","ESR","CRP","PT","INR","ABG","Electrolytes","Sodium","Potassium"};
            String testName = "General Lab Test";
            String lm = message.toLowerCase();
            for (String t : testKeywords) {
                if (lm.contains(t.toLowerCase())) { testName = t; break; }
            }

            LabOrder order = new LabOrder();
            order.setPatient(patient);
            order.setTestName(testName);
            order.setTestCategory("General");
            order.setPriority("ROUTINE");
            order.setCollectionDate(java.time.LocalDateTime.now());
            Doctor doc = extractDoctor(message);
            if (doc != null) order.setDoctor(doc);
            order = numbers.save(RecordNumbers.Kind.LAB_ORDER, order, LabOrder::setOrderNumber, labRepo);

            return "🧪 **Lab Order Created**\n\n• **Order #:** " + order.getOrderNumber() + "\n• **Patient:** " + patient.getFirstName() + " " + patient.getLastName() + " (MRN: " + patient.getMrn() + ")\n• **Test:** " + testName + "\n• **Priority:** ROUTINE\n\nThe lab order is now visible in the Laboratory module. [NAV:/lab]";
        } catch (Exception e) {
            return "Could not create lab order: " + e.getMessage();
        }
    }

    // ── Reconstruct registration context from conversation history ──
    private String reconstructRegistrationContext(List<ChatMessage> history, String latestMessage) {
        int threadStart = -1;
        for (int i = history.size() - 1; i >= 0; i--) {
            ChatMessage m = history.get(i);
            if ("user".equals(m.getRole())) {
                String c = m.getContent().toLowerCase();
                if (c.contains("register") || c.contains("new patient") || c.contains("add patient") || c.contains("create patient")) {
                    threadStart = i;
                    break;
                }
            }
        }
        if (threadStart < 0) return latestMessage;
        StringBuilder combined = new StringBuilder();
        for (int i = threadStart; i < history.size(); i++) {
            ChatMessage m = history.get(i);
            if ("user".equals(m.getRole())) combined.append(m.getContent()).append(" ");
        }
        return combined.toString().trim();
    }

    // ── ACTION: Register Patient ──────────────────────────────
    private String handleRegisterPatient(String message) {
        try {
            // Extract name — most specific patterns first
            String firstName = null, lastName = null;
            String stripped = message.replaceAll("[,;:]", " ");

            // Pattern 1: "new patient John Michael" or "register patient John Michael"
            java.util.regex.Matcher nm1 = java.util.regex.Pattern
                .compile("(?:new\\s+patient|register(?:\\s+new)?\\s+patient|add\\s+patient|create\\s+patient)\\s+([A-Za-z]+)\\s+([A-Za-z]+)", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(stripped);
            if (nm1.find()) { firstName = nm1.group(1); lastName = nm1.group(2); }

            // Pattern 2: "name: John Michael"
            if (firstName == null) {
                java.util.regex.Matcher nm2 = java.util.regex.Pattern
                    .compile("name\\s*[:\\s]\\s*([A-Za-z]+)\\s+([A-Za-z]+)", java.util.regex.Pattern.CASE_INSENSITIVE)
                    .matcher(stripped);
                if (nm2.find()) { firstName = nm2.group(1); lastName = nm2.group(2); }
            }

            // Pattern 3: two consecutive non-keyword capitalized words
            if (firstName == null) {
                java.util.Set<String> skip = new java.util.HashSet<>(java.util.Arrays.asList(
                    "register", "create", "add", "new", "patient", "first", "last", "name",
                    "male", "female", "other", "dob", "date", "birth", "phone", "email",
                    "please", "could", "would", "can", "the", "for", "with"));
                java.util.regex.Matcher nm3 = java.util.regex.Pattern
                    .compile("([A-Z][a-z]+)\\s+([A-Z][a-z]+)", java.util.regex.Pattern.CASE_INSENSITIVE)
                    .matcher(stripped);
                while (nm3.find()) {
                    String fn = nm3.group(1).toLowerCase(), ln = nm3.group(2).toLowerCase();
                    if (!skip.contains(fn) && !skip.contains(ln)) { firstName = nm3.group(1); lastName = nm3.group(2); break; }
                }
            }

            if (firstName == null) {
                return "I'll register the new patient. What is the patient's **full name** (first and last name)?";
            }

            // Extract DOB
            LocalDate dob = extractDate(message);
            if (dob == null) {
                return "Got it — registering **" + firstName + " " + lastName + "**.\n\nWhat is the patient's **date of birth**? (e.g. 1990-05-15, 15 May 1990)";
            }

            // Extract gender
            String gender = null;
            String lm = message.toLowerCase();
            if (lm.contains("female") || lm.contains("woman") || lm.contains("girl") || lm.contains("f ") || lm.contains(" f,")) gender = "FEMALE";
            else if (lm.contains("male") || lm.contains("man") || lm.contains("boy") || lm.contains("m ") || lm.contains(" m,")) gender = "MALE";
            if (gender == null) {
                return "What is **" + firstName + " " + lastName + "'s** gender? (Male / Female / Other)";
            }

            // Extract phone — look after "phone/mobile/tel" keyword first, then standalone 10+ digit number
            String phone = null;
            java.util.regex.Matcher phoneKw = java.util.regex.Pattern
                .compile("(?:phone|mobile|mob|ph|tel|contact)[:\\s]+([\\d\\s\\-+]{10,15})", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(message);
            if (phoneKw.find()) phone = phoneKw.group(1).replaceAll("[\\s\\-]", "");
            if (phone == null) {
                // Fallback: any 10-digit block not preceded by a date separator
                java.util.regex.Matcher phoneNum = java.util.regex.Pattern
                    .compile("(?<!\\d[\\-/])(?<![\\-/]\\d)\\b(\\d{10,12})\\b(?![\\-/]\\d)")
                    .matcher(message);
                if (phoneNum.find()) phone = phoneNum.group(1);
            }
            if (phone == null) {
                return "What is **" + firstName + " " + lastName + "'s** phone number?";
            }

            // Extract email (optional)
            String email = null;
            java.util.regex.Matcher emailMatcher = java.util.regex.Pattern.compile("[a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,}").matcher(message);
            if (emailMatcher.find()) email = emailMatcher.group();

            // All required info collected — create the patient
            Patient patient = new Patient();
            patient.setFirstName(firstName);
            patient.setLastName(lastName);
            patient.setGender(gender);
            patient.setDateOfBirth(dob);
            patient.setPhone(phone);
            patient.setEmail(email);
            patient.setStatus("ACTIVE");
            Patient saved = numbers.save(RecordNumbers.Kind.PATIENT, patient, Patient::setMrn, patientRepo);

            int age = LocalDate.now().getYear() - dob.getYear();
            return "✅ **New Patient Registered Successfully!**\n\n" +
                "• **MRN:** " + saved.getMrn() + "\n" +
                "• **Name:** " + saved.getFirstName() + " " + saved.getLastName() + "\n" +
                "• **Date of Birth:** " + dob.format(DateTimeFormatter.ofPattern("dd MMM yyyy")) + " (Age " + age + ")\n" +
                "• **Gender:** " + gender + "\n" +
                "• **Phone:** " + phone + "\n" +
                (email != null ? "• **Email:** " + email + "\n" : "") +
                "\nThe patient is now visible in the Patients module. [NAV:/patients]";

        } catch (Exception e) {
            return "I couldn't register the patient: " + e.getMessage()
                + "\n\nPlease try: *Register new patient John Michael, DOB 1990-05-15, Male, Phone 9876543210*";
        }
    }

    // ── ACTION: Update Patient ────────────────────────────────
    private String handleUpdatePatient(String message) {
        try {
            // Find patient — try targeted patterns before generic search
            List<Patient> patients = new ArrayList<>();

            // Pattern: "edit/update Ruben patient" or "edit/update patient Ruben"
            java.util.regex.Matcher editMatcher = java.util.regex.Pattern
                .compile("(?:edit|update|change|modify)\\s+([A-Za-z]+(?:\\s+[A-Za-z]+)?)\\s+patient", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(message);
            if (editMatcher.find()) patients = safeSearch(editMatcher.group(1).trim());

            // Pattern: "patient Ruben" or "patient named Ruben"
            if (patients.isEmpty()) {
                java.util.regex.Matcher patMatcher = java.util.regex.Pattern
                    .compile("patient\\s+(?:named?\\s+)?([A-Za-z]+(?:\\s+[A-Za-z]+)?)", java.util.regex.Pattern.CASE_INSENSITIVE)
                    .matcher(message);
                if (patMatcher.find()) {
                    String cand = patMatcher.group(1).trim();
                    // Skip action words that might follow "patient"
                    if (!cand.matches("(?i)(his|her|their|the|a|an|record|name|info).*"))
                        patients = safeSearch(cand);
                }
            }

            // Fallback to generic search
            if (patients.isEmpty()) patients = searchPatientInText(message);

            if (patients.isEmpty()) {
                String all = patientRepo.findAll().stream()
                    .map(p -> "• " + p.getFirstName() + " " + p.getLastName() + " (MRN: " + p.getMrn() + ")")
                    .collect(java.util.stream.Collectors.joining("\n"));
                return "Which patient would you like to update? Registered patients:\n" + all
                    + "\n\nPlease specify by name or MRN, e.g. *Update patient John Michael — change name to Robert Parker*";
            }
            Patient patient = patients.get(0);
            String lm = message.toLowerCase();
            boolean changed = false;

            // Update name — look for "name to/is X Y" or "rename to X Y"
            java.util.regex.Matcher nameMatcher = java.util.regex.Pattern
                .compile("(?:name\\s+(?:to|is)|rename\\s+(?:to)?|change\\s+name\\s+(?:to|to be)?)\\s+([A-Za-z]+)\\s+([A-Za-z]+)", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(message);
            if (nameMatcher.find()) {
                patient.setFirstName(nameMatcher.group(1));
                patient.setLastName(nameMatcher.group(2));
                changed = true;
            }

            // Update gender — handle "male", "mail" (typo), "female", "man", "woman"
            if (lm.contains("female") || lm.contains("woman") || lm.contains("girl")) {
                patient.setGender("FEMALE"); changed = true;
            } else if (lm.matches(".*\\b(mail|male|man|boy)\\b.*")) {
                patient.setGender("MALE"); changed = true;
            } else if (lm.contains("other")) {
                patient.setGender("OTHER"); changed = true;
            }

            // Update phone
            java.util.regex.Matcher phoneKw = java.util.regex.Pattern
                .compile("(?:phone|mobile|mob|tel|contact)\\s+(?:to|is)?\\s*([\\d\\s\\-+]{10,15})", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(message);
            if (phoneKw.find()) { patient.setPhone(phoneKw.group(1).replaceAll("[\\s\\-]", "")); changed = true; }

            // Update email
            java.util.regex.Matcher emailM = java.util.regex.Pattern
                .compile("email\\s+(?:to|is)?\\s*([a-zA-Z0-9._%+\\-]+@[a-zA-Z0-9.\\-]+\\.[a-zA-Z]{2,})", java.util.regex.Pattern.CASE_INSENSITIVE)
                .matcher(message);
            if (emailM.find()) { patient.setEmail(emailM.group(1)); changed = true; }

            // Update DOB
            LocalDate newDob = extractDate(message);
            if (newDob != null && !newDob.equals(patient.getDateOfBirth())) {
                patient.setDateOfBirth(newDob);
                changed = true;
            }

            if (!changed) {
                return "I found patient **" + patient.getFirstName() + " " + patient.getLastName()
                    + "** (MRN: " + patient.getMrn() + ") but couldn't identify what to update.\n\n"
                    + "Please specify what to change, e.g.:\n"
                    + "• *change name to Robert Parker*\n"
                    + "• *change gender to Male*\n"
                    + "• *change phone to 9876543210*";
            }

            patientRepo.save(patient);
            return "⚡ **Patient Updated Successfully!**\n\n"
                + "• **MRN:** " + patient.getMrn() + "\n"
                + "• **Name:** " + patient.getFirstName() + " " + patient.getLastName() + "\n"
                + "• **Gender:** " + patient.getGender() + "\n"
                + "• **Phone:** " + patient.getPhone() + "\n"
                + (patient.getEmail() != null ? "• **Email:** " + patient.getEmail() + "\n" : "")
                + "\nThe patient record has been updated. [NAV:/patients]";

        } catch (Exception e) {
            return "I couldn't update the patient: " + e.getMessage()
                + "\n\nTry: *Update patient Ruben Barca — change name to Robert Parker and gender to Male*";
        }
    }

    // ── ACTION: Book Appointment ──────────────────────────────
    private String handleBookAppointment(String message) {
        try {
            // The combined message may contain multiple user turns joined together.
            // Patient name comes from the FIRST sentence (the original booking request).
            // Doctor/date/time may come from any part of the combined string.
            String firstSentence = message.split("\\s{2,}|(?<=\\.)\\s+")[0].trim();

            // Extract patient — search in first sentence first, then full message
            List<Patient> patients = searchPatientInText(firstSentence);
            if (patients.isEmpty()) patients = searchPatientInText(message);

            if (patients.isEmpty()) {
                String allPatients = patientRepo.findAll().stream()
                    .map(p -> String.format("• %s %s (MRN: %s)", p.getFirstName(), p.getLastName(), p.getMrn()))
                    .collect(java.util.stream.Collectors.joining("\n"));
                return "I need a patient name or MRN to book the appointment. Registered patients:\n" + allPatients
                    + "\n\nPlease specify: *Book appointment for [patient name] with Dr. [doctor] on [date] at [time]*";
            }
            Patient patient = patients.get(0);

            // Extract doctor — search full combined message
            Doctor doctor = extractDoctor(message);
            if (doctor == null) {
                String allDocs = doctorRepo.findAll().stream()
                    .map(d -> String.format("• Dr. %s %s (%s)", d.getFirstName(), d.getLastName(),
                        d.getDepartment() != null ? d.getDepartment().getName() : ""))
                    .collect(java.util.stream.Collectors.joining("\n"));
                return "Found patient: **" + patient.getFirstName() + " " + patient.getLastName() + "** (MRN: " + patient.getMrn() + ")\n\n"
                    + "Which doctor? Available doctors:\n" + allDocs
                    + "\n\nPlease specify the doctor name.";
            }

            // Extract date
            LocalDate date = extractDate(message);
            if (date == null) {
                return "Found patient **" + patient.getFirstName() + " " + patient.getLastName() + "** and doctor **Dr. " + doctor.getFirstName() + " " + doctor.getLastName() + "**.\n\n"
                    + "What date should I book? (e.g. tomorrow, 2026-06-25, next Monday)";
            }

            // Extract time
            LocalTime time = extractTime(message);
            if (time == null) {
                return "Almost there! What time should I book the appointment on " + date + "? (e.g. 10:00 AM, 14:30)";
            }

            Appointment appt = new Appointment();
            appt.setPatient(patient);
            appt.setDoctor(doctor);
            if (doctor.getDepartment() != null) appt.setDepartment(doctor.getDepartment());
            appt.setAppointmentDate(date);
            appt.setAppointmentTime(time);
            appt.setVisitType("OPD");
            appt.setPriority("NORMAL");
            appt.setReasonForVisit(extractReason(message));
            Appointment saved = bookings.book(RecordNumbers.Kind.CHAT_APPOINTMENT, date, appt);

            return "✅ **Appointment Booked Successfully!**\n\n"
                + "• **Appointment #:** " + saved.getAppointmentNumber() + "\n"
                + "• **Patient:** " + patient.getFirstName() + " " + patient.getLastName() + " (MRN: " + patient.getMrn() + ")\n"
                + "• **Doctor:** Dr. " + doctor.getFirstName() + " " + doctor.getLastName() + "\n"
                + (doctor.getDepartment() != null ? "• **Department:** " + doctor.getDepartment().getName() + "\n" : "")
                + "• **Date:** " + date.format(DateTimeFormatter.ofPattern("dd MMM yyyy")) + "\n"
                + "• **Time:** " + time.format(DateTimeFormatter.ofPattern("HH:mm")) + "\n"
                + "• **Status:** BOOKED\n\n"
                + "The appointment is now visible in the Appointments module. [NAV:/appointments]";

        } catch (Exception e) {
            return "I couldn't book the appointment: " + e.getMessage()
                + "\n\nPlease try: *Book appointment for [patient] with Dr. [name] on [date] at [time]*";
        }
    }

    // ── ACTION: Generate Prescription ────────────────────────
    private String handleGeneratePrescription(String message) {
        try {
            List<Patient> patients = searchPatientInText(message);
            if (patients.isEmpty()) {
                return "Which patient's prescription should I generate? Please specify a patient name or MRN.\n\nExample: *Generate prescription for Nike Walt*";
            }
            Patient p = patients.get(0);

            // Get latest consultation for diagnosis and medications
            List<Consultation> consults = consultationRepo.findByPatientIdOrderByConsultedAtDescIdDesc(p.getId());
            Consultation latest = consults.isEmpty() ? null : consults.get(0);

            // Get latest vitals
            List<Vitals> vitals = vitalsRepo.findByPatientIdOrderByRecordedAtDescIdDesc(p.getId());
            Vitals v = vitals.isEmpty() ? null : vitals.get(0);

            // Get latest doctor from appointment
            List<Appointment> appts = appointmentRepo.findByPatientIdOrderById(p.getId());
            Appointment lastAppt = appts.isEmpty() ? null : appts.get(appts.size() - 1);
            String doctorName = lastAppt != null && lastAppt.getDoctor() != null
                ? "Dr. " + safe(lastAppt.getDoctor().getFirstName()) + " " + safe(lastAppt.getDoctor().getLastName())
                : "Attending Physician";

            DateTimeFormatter dtf = DateTimeFormatter.ofPattern("dd MMM yyyy");
            String today = LocalDate.now().format(dtf);

            StringBuilder rx = new StringBuilder();
            rx.append("# PRESCRIPTION\n");
            rx.append("---\n");
            rx.append("**Patient:** ").append(safe(p.getTitle())).append(" ").append(safe(p.getFirstName())).append(" ").append(safe(p.getLastName())).append("\n");
            rx.append("**MRN:** ").append(safe(p.getMrn())).append("  |  ");
            rx.append("**DOB:** ").append(safe(p.getDateOfBirth())).append("  |  ");
            rx.append("**Gender:** ").append(safe(p.getGender())).append("\n");
            rx.append("**Date:** ").append(today).append("  |  ");
            rx.append("**Physician:** ").append(doctorName).append("\n");
            rx.append("---\n");

            if (v != null) {
                rx.append("**Vitals:** BP ").append(safe(v.getBloodPressure()))
                  .append(" | Pulse ").append(safe(v.getPulseRate())).append("/min")
                  .append(" | Temp ").append(safe(v.getTemperature())).append("°C")
                  .append(" | SpO2 ").append(safe(v.getSpo2())).append("%\n");
                rx.append("---\n");
            }

            if (latest != null) {
                rx.append("**Chief Complaint / Subjective:** ").append(safe(latest.getSubjective())).append("\n");
                rx.append("**Diagnosis:** ").append(safe(latest.getDiagnosisDescription())).append("\n");
                if (latest.getIcd10Code() != null) rx.append("**ICD-10:** ").append(latest.getIcd10Code()).append("\n");
                rx.append("---\n");
                rx.append("### Medications (℞)\n");
                rx.append(parsePrescriptionLines(latest.getPrescription()));
                rx.append("---\n");
                rx.append("**Advice:** ").append(safe(latest.getAdvice())).append("\n");
                rx.append("**Follow-Up:** ").append(latest.getFollowUpDate() != null
                    ? latest.getFollowUpDate().format(DateTimeFormatter.ofPattern("dd MMM yyyy")) : "Not specified").append("\n");
            } else {
                rx.append("**Note:** No consultation found. Please write the consultation first.\n");
            }

            rx.append("---\n");
            rx.append("*This prescription is computer-generated from Joe HIS.*");

            return "✅ **Prescription Generated** for " + safe(p.getFirstName()) + " " + safe(p.getLastName()) + "\n\n" + rx;

        } catch (Exception e) {
            return "Error generating prescription: " + e.getMessage();
        }
    }

    // ── ACTION: Generate Discharge Summary ───────────────────
    private String handleGenerateDischargeSummary(String message) {
        try {
            List<Patient> patients = searchPatientInText(message);
            if (patients.isEmpty()) {
                return "Which patient's discharge summary should I generate? Please specify a patient name or MRN.\n\nExample: *Generate discharge summary for Nike Walt*";
            }
            Patient p = patients.get(0);

            List<Consultation> consults = consultationRepo.findByPatientIdOrderByConsultedAtDescIdDesc(p.getId());
            Consultation latest = consults.isEmpty() ? null : consults.get(0);
            List<Vitals> vitals = vitalsRepo.findByPatientIdOrderByRecordedAtDescIdDesc(p.getId());
            Vitals v = vitals.isEmpty() ? null : vitals.get(0);
            List<LabOrder> labs = labRepo.findByPatientIdOrderByIdDesc(p.getId());
            List<Appointment> appts = appointmentRepo.findByPatientIdOrderById(p.getId());
            Appointment lastAppt = appts.isEmpty() ? null : appts.get(appts.size() - 1);
            String doctorName = lastAppt != null && lastAppt.getDoctor() != null
                ? "Dr. " + safe(lastAppt.getDoctor().getFirstName()) + " " + safe(lastAppt.getDoctor().getLastName())
                : "Attending Physician";

            DateTimeFormatter dtf = DateTimeFormatter.ofPattern("dd MMM yyyy");
            String today = LocalDate.now().format(dtf);

            StringBuilder ds = new StringBuilder();
            ds.append("# DISCHARGE SUMMARY\n");
            ds.append("---\n");
            ds.append("**Patient:** ").append(safe(p.getTitle())).append(" ").append(safe(p.getFirstName())).append(" ").append(safe(p.getLastName())).append("\n");
            ds.append("**MRN:** ").append(safe(p.getMrn())).append("  |  ");
            ds.append("**DOB:** ").append(safe(p.getDateOfBirth())).append("  |  ");
            ds.append("**Gender:** ").append(safe(p.getGender())).append("  |  ");
            ds.append("**Blood Group:** ").append(safe(p.getBloodGroup())).append("\n");
            ds.append("**Discharge Date:** ").append(today).append("  |  ");
            ds.append("**Attending:** ").append(doctorName).append("\n");
            ds.append("---\n");

            if (latest != null) {
                ds.append("### Clinical Summary\n");
                ds.append("**Subjective / Chief Complaint:** ").append(safe(latest.getSubjective())).append("\n");
                ds.append("**Objective Findings:** ").append(safe(latest.getObjective())).append("\n");
                ds.append("**Diagnosis:** ").append(safe(latest.getDiagnosisDescription()))
                  .append(latest.getIcd10Code() != null ? " (ICD-10: " + latest.getIcd10Code() + ")" : "").append("\n");
                ds.append("**Assessment:** ").append(safe(latest.getAssessment())).append("\n");
                ds.append("---\n");
                ds.append("### Treatment Given\n");
                ds.append(latest.getTreatmentPlan() != null ? latest.getTreatmentPlan() : "As per OPD protocol").append("\n");
                ds.append("---\n");
                ds.append("### Medications on Discharge\n");
                ds.append(parsePrescriptionLines(latest.getPrescription()));
                ds.append("---\n");
                ds.append("**Advice:** ").append(safe(latest.getAdvice())).append("\n");
                ds.append("**Follow-Up:** ").append(latest.getFollowUpDate() != null
                    ? latest.getFollowUpDate().format(DateTimeFormatter.ofPattern("dd MMM yyyy")) : "Not specified").append("\n");
            }

            if (v != null) {
                ds.append("---\n");
                ds.append("### Vitals at Discharge\n");
                ds.append("BP: ").append(safe(v.getBloodPressure()))
                  .append("  |  Pulse: ").append(safe(v.getPulseRate())).append("/min")
                  .append("  |  Temp: ").append(safe(v.getTemperature())).append("°C")
                  .append("  |  SpO2: ").append(safe(v.getSpo2())).append("%")
                  .append("  |  Weight: ").append(safe(v.getWeight())).append(" kg\n");
            }

            if (!labs.isEmpty()) {
                ds.append("---\n");
                ds.append("### Lab Results Summary\n");
                Function<LabOrder, String> written = catalogue.written();
                labs.stream().limit(5).forEach(o -> ds
                    .append("- ").append(safe(o.getTestName()))
                    .append(": ").append(o.getResult() != null ? written.apply(o) : "Pending")
                    .append(" [Ref: ").append(o.getReferenceRange() != null ? o.getReferenceRange() : "N/A").append("]\n"));
            }

            ds.append("---\n");
            ds.append("*This discharge summary is computer-generated from Joe HIS.*");

            return "✅ **Discharge Summary Generated** for " + safe(p.getFirstName()) + " " + safe(p.getLastName()) + "\n\n" + ds;

        } catch (Exception e) {
            return "Error generating discharge summary: " + e.getMessage();
        }
    }

    // ── ACTION: Generate Lab Report ───────────────────────────
    private String handleGenerateLabReport(String message) {
        try {
            // Find lab order by order number or patient name
            LabOrder order = findLabOrder(message);
            if (order == null) {
                List<LabOrder> pending = labRepo.findAllByOrderByIdDesc().stream()
                    .filter(o -> o.getStatus() == LabOrder.Status.RESULT_ENTERED
                              || o.getStatus() == LabOrder.Status.RECEIVED
                              || o.getStatus() == LabOrder.Status.PROCESSING)
                    .limit(5).toList();
                if (pending.isEmpty()) return "No pending lab orders found to generate a report for. Please specify an order number.";
                String list = pending.stream().map(o -> String.format("• %s — %s (%s) | Status: %s",
                    o.getOrderNumber(), o.getTestName(),
                    o.getPatient() != null ? o.getPatient().getFirstName() + " " + o.getPatient().getLastName() : "?",
                    o.getStatus())).collect(java.util.stream.Collectors.joining("\n"));
                return "Which lab order should I generate the report for?\n\n" + list + "\n\nSpecify the order number (e.g. LAB-20260623-0001).";
            }

            // Build prompt for AI
            String prompt = "Generate a professional clinical lab report for the following test result.\n\n"
                + "Test: " + safe(order.getTestName()) + "\n"
                + "Result: " + catalogue.written().apply(order) + "\n"
                + "Reference Range: " + safe(order.getReferenceRange()) + "\n"
                + "Patient: " + (order.getPatient() != null ? order.getPatient().getFirstName() + " " + order.getPatient().getLastName() : "?") + "\n"
                + "Clinical Notes: " + safe(order.getClinicalNotes()) + "\n\n"
                + "Write: 1) interpretation (normal/abnormal/critical), 2) clinical significance, 3) suggested follow-up. Keep it under 150 words, professional tone.";

            String report = callBedrock("You are a clinical pathologist writing lab reports.", List.of(Map.of("role","user","content",prompt)));

            // Save remarks back to the order
            order.setRemarks(report);
            labRepo.save(order);

            return "✅ **Lab Report Generated & Saved** (Order: " + order.getOrderNumber() + ")\n\n" + report
                + "\n\n*Report saved to the lab order remarks field.*";

        } catch (Exception e) {
            return "Error generating lab report: " + e.getMessage();
        }
    }

    // ── ACTION: Generate Radiology Report ────────────────────
    private String handleGenerateRadiologyReport(String message) {
        try {
            RadiologyOrder order = findRadiologyOrder(message);
            if (order == null) {
                List<RadiologyOrder> pending = radiologyRepo.findAllByOrderByIdDesc().stream()
                    .filter(o -> o.getStatus() == RadiologyOrder.Status.ORDERED
                              || o.getStatus() == RadiologyOrder.Status.IN_PROGRESS)
                    .limit(5).toList();
                if (pending.isEmpty()) return "No pending radiology orders found. Please specify an order number.";
                String list = pending.stream().map(o -> String.format("• %s — %s %s (%s) | Status: %s",
                    o.getOrderNumber(), safe(o.getModality()), safe(o.getProcedure()),
                    o.getPatient() != null ? o.getPatient().getFirstName() + " " + o.getPatient().getLastName() : "?",
                    o.getStatus())).collect(java.util.stream.Collectors.joining("\n"));
                return "Which radiology order should I generate the report for?\n\n" + list + "\n\nSpecify the order number (e.g. RAD-20260623-0001).";
            }

            String prompt = "Generate a professional radiology report for the following imaging order.\n\n"
                + "Modality: " + safe(order.getModality()) + "\n"
                + "Procedure: " + safe(order.getProcedure()) + "\n"
                + "Clinical History: " + safe(order.getClinicalHistory()) + "\n"
                + "Findings (if any): " + safe(order.getFindings()) + "\n"
                + "Patient: " + (order.getPatient() != null ? order.getPatient().getFirstName() + " " + order.getPatient().getLastName() : "?") + "\n\n"
                + "Write a structured radiology report with: Technique, Findings, Impression, and Recommendation. Professional tone, under 200 words.";

            String report = callBedrock("You are a radiologist writing imaging reports.", List.of(Map.of("role","user","content",prompt)));

            // Save impression and findings back
            order.setImpression(report);
            radiologyRepo.save(order);

            return "✅ **Radiology Report Generated & Saved** (Order: " + order.getOrderNumber() + ")\n\n" + report
                + "\n\n*Report saved to the radiology order impression field.*";

        } catch (Exception e) {
            return "Error generating radiology report: " + e.getMessage();
        }
    }

    // ── Helpers: find orders ──────────────────────────────────
    private LabOrder findLabOrder(String message) {
        Matcher m = Pattern.compile("LAB-[0-9]+-[0-9]+", Pattern.CASE_INSENSITIVE).matcher(message);
        if (m.find()) return labRepo.findAll().stream()
            .filter(o -> o.getOrderNumber() != null && o.getOrderNumber().equalsIgnoreCase(m.group())).findFirst().orElse(null);
        String term = extractSearchTerm(message);
        if (term != null) {
            List<Patient> pts = safeSearch(term);
            if (!pts.isEmpty()) {
                return labRepo.findByPatientIdOrderByIdDesc(pts.get(0).getId()).stream().findFirst().orElse(null);
            }
        }
        return null;
    }

    private RadiologyOrder findRadiologyOrder(String message) {
        Matcher m = Pattern.compile("RAD-[0-9]+-[0-9]+", Pattern.CASE_INSENSITIVE).matcher(message);
        if (m.find()) return radiologyRepo.findAll().stream()
            .filter(o -> o.getOrderNumber() != null && o.getOrderNumber().equalsIgnoreCase(m.group())).findFirst().orElse(null);
        String term = extractSearchTerm(message);
        if (term != null) {
            List<Patient> pts = safeSearch(term);
            if (!pts.isEmpty()) {
                return radiologyRepo.findByPatientIdOrderByIdDesc(pts.get(0).getId()).stream().findFirst().orElse(null);
            }
        }
        return null;
    }

    private List<Patient> searchPatientInText(String text) {
        String term = extractSearchTerm(text);
        if (term == null) return Collections.emptyList();
        // Filter out doctor names from patient search
        List<String> doctorNames = doctorRepo.findAll().stream()
            .flatMap(d -> java.util.stream.Stream.of(
                d.getFirstName() != null ? d.getFirstName().toLowerCase() : "",
                d.getLastName()  != null ? d.getLastName().toLowerCase()  : ""))
            .filter(n -> !n.isEmpty()).toList();
        String termLower = term.toLowerCase();
        if (doctorNames.stream().anyMatch(n -> n.equals(termLower))) return Collections.emptyList();
        return safeSearch(term);
    }

    private List<Patient> safeSearch(String term) {
        try {
            List<Patient> r = patientRepo.search(term);
            if (r.isEmpty() && term.contains(" ")) {
                Set<Long> seen = new LinkedHashSet<>(); List<Patient> merged = new ArrayList<>();
                for (String w : term.split("\\s+")) {
                    if (w.length() < 2) continue;
                    for (Patient p : patientRepo.search(w)) { if (seen.add(p.getId())) merged.add(p); }
                }
                return merged;
            }
            return r;
        } catch (Exception e) { return Collections.emptyList(); }
    }

    // ── Helpers: extract doctor, date, time from message ─────
    private Doctor extractDoctor(String message) {
        List<Doctor> all = doctorRepo.findAll();
        String lower = message.toLowerCase();
        for (Doctor d : all) {
            String first = d.getFirstName() != null ? d.getFirstName().toLowerCase() : "";
            String last  = d.getLastName()  != null ? d.getLastName().toLowerCase()  : "";
            String full  = (first + " " + last).trim();
            // Match full name, last name, or first name after Dr./doctor/with
            if (!full.isEmpty()  && lower.contains(full))  return d;
            if (!last.isEmpty()  && (lower.contains("dr. " + last) || lower.contains("dr "  + last) ||
                                     lower.contains("doctor " + last) || lower.contains("with " + last))) return d;
            if (!first.isEmpty() && (lower.contains("dr. " + first) || lower.contains("dr " + first) ||
                                     lower.contains("doctor " + first) || lower.contains("with " + first))) return d;
            // Plain first name mentioned anywhere (only if unambiguous — single-word match)
            if (!first.isEmpty() && first.length() > 2 && lower.matches(".*\\b" + Pattern.quote(first) + "\\b.*")) return d;
        }
        return null;
    }

    private LocalDate extractDate(String message) {
        String lower = message.toLowerCase();
        LocalDate today = LocalDate.now();
        if (lower.contains("today"))    return today;
        if (lower.contains("day after tomorrow")) return today.plusDays(2);
        if (lower.contains("tomorrow")) return today.plusDays(1);
        // next Monday/Tuesday/...
        java.util.regex.Matcher dm = Pattern.compile("next\\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)", Pattern.CASE_INSENSITIVE).matcher(lower);
        if (dm.find()) {
            java.time.DayOfWeek target = java.time.DayOfWeek.valueOf(dm.group(1).toUpperCase());
            LocalDate d = today.plusDays(1);
            while (d.getDayOfWeek() != target) d = d.plusDays(1);
            return d;
        }
        // ISO date: 2026-06-25
        java.util.regex.Matcher iso = Pattern.compile("(\\d{4}-\\d{2}-\\d{2})").matcher(message);
        if (iso.find()) { try { return LocalDate.parse(iso.group(1)); } catch (DateTimeParseException ignored) {} }
        // dd/MM/yyyy or dd-MM-yyyy
        java.util.regex.Matcher dmy = Pattern.compile("(\\d{1,2})[/-](\\d{1,2})[/-](\\d{4})").matcher(message);
        if (dmy.find()) { try { return LocalDate.of(Integer.parseInt(dmy.group(3)), Integer.parseInt(dmy.group(2)), Integer.parseInt(dmy.group(1))); } catch (Exception ignored) {} }
        // "25 June" or "June 25"
        java.util.regex.Matcher dm2 = Pattern.compile("(\\d{1,2})\\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\\s+(\\d{4}))?", Pattern.CASE_INSENSITIVE).matcher(message);
        if (dm2.find()) {
            int day = Integer.parseInt(dm2.group(1));
            int month = List.of("jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec").indexOf(dm2.group(2).toLowerCase()) + 1;
            int year = dm2.group(3) != null ? Integer.parseInt(dm2.group(3)) : today.getYear();
            try { return LocalDate.of(year, month, day); } catch (Exception ignored) {}
        }
        return null;
    }

    private LocalTime extractTime(String message) {
        // HH:MM AM/PM
        Matcher ampm = Pattern.compile("(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)", Pattern.CASE_INSENSITIVE).matcher(message);
        if (ampm.find()) {
            int h = Integer.parseInt(ampm.group(1));
            int m = ampm.group(2) != null ? Integer.parseInt(ampm.group(2)) : 0;
            if (ampm.group(3).equalsIgnoreCase("pm") && h < 12) h += 12;
            if (ampm.group(3).equalsIgnoreCase("am") && h == 12) h = 0;
            try { return LocalTime.of(h, m); } catch (Exception ignored) {}
        }
        // HH:MM 24h
        Matcher hm = Pattern.compile("\\b(\\d{1,2}):(\\d{2})\\b").matcher(message);
        if (hm.find()) {
            try { return LocalTime.of(Integer.parseInt(hm.group(1)), Integer.parseInt(hm.group(2))); } catch (Exception ignored) {}
        }
        return null;
    }

    private String extractReason(String message) {
        Matcher m = Pattern.compile("(?:for|reason|regarding|about)\\s+(.{5,60}?)(?:\\s+(?:with|on|at|$))", Pattern.CASE_INSENSITIVE).matcher(message);
        return m.find() ? m.group(1).trim() : "General consultation";
    }

    // ── System prompt ─────────────────────────────────────────
    private String buildSystemPrompt(String context) {
        return "You are the Joe HIS (Hospital Information System) assistant. " +
               "You help hospital staff — doctors, nurses, lab technicians, receptionists, and admins — " +
               "by answering questions about patients, lab results, appointments, radiology, and hospital operations. " +
               "Always include MRN when referencing patients. For lab results, note if values are abnormal. " +
               "Be concise and clear. Use bullet points for lists. " +
               "If information is not in the provided data, say so clearly.\n\n" +
               "=== CAPABILITIES (permission-controlled) ===\n" +
               "Patients: register, update, delete (deactivate) | Appointments: book, cancel | Check-In: check in patient | " +
               "Triage: record vitals (BP, temperature, pulse, SpO2, weight, height) | Lab: create lab orders | " +
               "OPD: generate prescriptions | IPD: generate discharge summaries | Reports: generate lab/radiology reports.\n" +
               "Each action checks the user's permissions. If they lack access, say so and redirect with [NAV:/path].\n" +
               "Data marked HIDDEN exists but this user may not see it: say that their account has no permission for it, and do not guess.\n" +
               "NEVER generate fake MRNs, appointment numbers, or IDs — the system generates these automatically.\n" +
               "For actions not handled above (pharmacy, billing, admission, stock), send the user to the right page.\n\n" +
               "=== NAVIGATION ===\n" +
               "If the user asks to open, go to, navigate to, or show a specific module/page, " +
               "include a [NAV:/path] tag at the END of your response (after your text). " +
               "Use the names on the screen. Available paths and their names:\n" +
               "  /dashboard     — Dashboard: what this user has to do today\n" +
               "  /patients      — Patients: registration and records\n" +
               "  /appointments  — Appointments: booking and the plan of the day\n" +
               "  /checkin       — Check-In: arrivals and the queue\n" +
               "  /triage        — Triage / Vitals: vital signs before the visit\n" +
               "  /opd           — OPD: outpatient visits, consultation and prescriptions\n" +
               "  /emergency     — Emergency: arrivals, triage and treatment\n" +
               "  /emr           — Clinical Records: everything known about a patient (EMR)\n" +
               "  /lab           — Laboratory: orders, samples and results\n" +
               "  /radiology     — Radiology: scans, images and reports\n" +
               "  /pharmacy      — Pharmacy: prescriptions and medicines\n" +
               "  /blood-bank    — Blood Bank: requests, blood units and donors\n" +
               "  /adt           — Admission: admission, transfer, discharge, beds (ADT)\n" +
               "  /ipd           — IPD: patients in the wards\n" +
               "  /nursing       — Nursing: care at the bedside\n" +
               "  /ot            — Operation Theatre (OT)\n" +
               "  /icu           — ICU\n" +
               "  /billing       — Billing: bills and payments\n" +
               "  /insurance     — Insurance: approvals and claims\n" +
               "  /inventory     — Inventory: items, purchase, stock and vendors\n" +
               "  /discharge     — Discharge: summary, clearances and gate pass\n" +
               "  /mrd           — MRD: files, coding, archive (medical records department)\n" +
               "  /followup      — Follow-Up: calls and visits after the treatment\n" +
               "  /reports       — Reports: figures of the whole hospital\n" +
               "  /users         — Users and their rights\n" +
               "  /settings      — Settings of the hospital\n" +
               "Example: if user says 'open lab', respond with your answer then append [NAV:/lab]\n\n" +
               "=== LIVE HOSPITAL DATA (fetched right now) ===\n" + context;
    }

    /** Told to the assistant instead of data this user may not see, so that it does not answer that there is none. */
    private static final String HIDDEN = ": HIDDEN, this user has no permission to see it\n";

    // ── Fetch relevant live data based on message keywords ────
    private String buildContext(String message) {
        String lower = message.toLowerCase();
        StringBuilder ctx = new StringBuilder();

        boolean hasHistory   = lower.matches(".*\\b(history|profile|summary|detail|record)\\b.*");
        boolean hasPatient   = lower.matches(".*\\b(patient|mrn|registered|admission|show|who|find)\\b.*") || hasHistory;
        boolean hasLab       = lower.matches(".*\\b(lab|result|test|blood|urine|culture|pathology|specimen|pending)\\b.*") || hasHistory;
        boolean hasAppoint   = lower.matches(".*\\b(appointment|schedule|today|booking|slot)\\b.*");
        boolean hasRadiology = lower.matches(".*\\b(radiology|x.?ray|mri|ct|scan|imaging|ultrasound)\\b.*") || hasHistory;
        boolean loadAll      = !hasPatient && !hasLab && !hasAppoint && !hasRadiology;

        // Try to find a specific patient by name or MRN in the message
        String searchTerm = extractSearchTerm(message);
        List<Patient> matchedPatients = Collections.emptyList();
        if (searchTerm != null && perm.seesPatients()) {
            try {
                matchedPatients = patientRepo.search(searchTerm);
                // If multi-word term returned nothing, try each word separately and merge
                if (matchedPatients.isEmpty() && searchTerm.contains(" ")) {
                    Set<Long> seen = new LinkedHashSet<>();
                    List<Patient> merged = new ArrayList<>();
                    for (String word : searchTerm.split("\\s+")) {
                        if (word.length() < 2) continue;
                        for (Patient p : patientRepo.search(word)) {
                            if (seen.add(p.getId())) merged.add(p);
                        }
                    }
                    matchedPatients = merged;
                }
            } catch (Exception ignored) {}
        }

        // If a specific patient was found and history is requested, load their full record
        if (!matchedPatients.isEmpty() && (hasHistory || hasLab || hasRadiology || hasPatient)) {
            Patient p = matchedPatients.get(0);
            ctx.append("PATIENT RECORD: ").append(safe(p.getTitle())).append(" ")
               .append(safe(p.getFirstName())).append(" ").append(safe(p.getLastName()))
               .append(" | MRN: ").append(safe(p.getMrn()))
               .append(" | DOB: ").append(safe(p.getDateOfBirth()))
               .append(" | Gender: ").append(safe(p.getGender()))
               .append(" | Blood Group: ").append(safe(p.getBloodGroup()))
               .append(" | Phone: ").append(safe(p.getPhone()))
               .append(" | Status: ").append(safe(p.getStatus())).append("\n\n");

            // Lab history for this patient
            if (!perm.seesLabResults()) ctx.append("LAB HISTORY").append(HIDDEN);
            else try {
                List<LabOrder> labs = labRepo.findByPatientIdOrderByIdDesc(p.getId());
                Function<LabOrder, String> written = catalogue.written();
                ctx.append("LAB HISTORY (").append(labs.size()).append(" orders):\n");
                labs.stream().limit(10).forEach(o -> ctx
                    .append("  - ").append(safe(o.getOrderNumber()))
                    .append(" | ").append(safe(o.getTestName()))
                    .append(" | Status: ").append(safe(o.getStatus()))
                    .append(" | Result: ").append(o.getResult() != null ? written.apply(o) : "pending")
                    .append(" [Ref: ").append(o.getReferenceRange() != null ? o.getReferenceRange() : "N/A").append("]")
                    .append(o.getRemarks() != null ? " — " + o.getRemarks() : "").append("\n"));
            } catch (Exception e) { ctx.append("  Lab data unavailable\n"); }

            // Radiology history
            if (!perm.seesImaging()) ctx.append("RADIOLOGY HISTORY").append(HIDDEN);
            else try {
                List<RadiologyOrder> rads = radiologyRepo.findByPatientIdOrderByIdDesc(p.getId());
                ctx.append("RADIOLOGY HISTORY (").append(rads.size()).append(" orders):\n");
                rads.stream().limit(5).forEach(o -> ctx
                    .append("  - ").append(safe(o.getModality())).append(" ").append(safe(o.getProcedure()))
                    .append(" | Status: ").append(safe(o.getStatus()))
                    .append(" | Impression: ").append(o.getImpression() != null ? o.getImpression() : "pending").append("\n"));
            } catch (Exception e) { ctx.append("  Radiology data unavailable\n"); }

            // Consultation history
            if (!perm.seesConsultations()) ctx.append("CONSULTATION HISTORY").append(HIDDEN);
            else try {
                List<Consultation> consults = consultationRepo.findByPatientIdOrderByConsultedAtDescIdDesc(p.getId());
                ctx.append("CONSULTATION HISTORY (").append(consults.size()).append(" visits):\n");
                consults.stream().limit(5).forEach(c -> ctx
                    .append("  - ").append(safe(c.getConsultedAt()))
                    .append(" | Assessment: ").append(safe(c.getAssessment()))
                    .append(" | Diagnosis: ").append(safe(c.getDiagnosisDescription()))
                    .append(" | Plan: ").append(safe(c.getTreatmentPlan())).append("\n"));
            } catch (Exception e) { ctx.append("  Consultation data unavailable\n"); }

            // Latest vitals
            if (!perm.seesVitals()) ctx.append("LATEST VITALS").append(HIDDEN);
            else try {
                List<Vitals> vitals = vitalsRepo.findByPatientIdOrderByRecordedAtDescIdDesc(p.getId());
                if (!vitals.isEmpty()) {
                    Vitals v = vitals.get(0);
                    ctx.append("LATEST VITALS (").append(safe(v.getRecordedAt())).append("):\n");
                    ctx.append("  BP: ").append(safe(v.getBloodPressure()))
                       .append(" | Pulse: ").append(safe(v.getPulseRate())).append("/min")
                       .append(" | Temp: ").append(safe(v.getTemperature())).append("°C")
                       .append(" | SpO2: ").append(safe(v.getSpo2())).append("%")
                       .append(" | Weight: ").append(safe(v.getWeight())).append(" kg")
                       .append(" | Chief Complaint: ").append(safe(v.getChiefComplaint())).append("\n");
                }
            } catch (Exception e) { ctx.append("  Vitals data unavailable\n"); }

            // Appointments for this patient
            if (!perm.seesAppointments()) ctx.append("APPOINTMENTS").append(HIDDEN);
            else try {
                List<Appointment> appts = appointmentRepo.findByPatientIdOrderById(p.getId());
                ctx.append("APPOINTMENTS (").append(appts.size()).append(" total):\n");
                appts.stream().limit(5).forEach(a -> {
                    String docName = a.getDoctor() != null
                            ? "Dr. " + safe(a.getDoctor().getFirstName()) + " " + safe(a.getDoctor().getLastName()) : "?";
                    ctx.append("  - ").append(safe(a.getAppointmentDate())).append(" ").append(safe(a.getAppointmentTime()))
                       .append(" → ").append(docName)
                       .append(" | Status: ").append(safe(a.getStatus())).append("\n");
                });
            } catch (Exception e) { ctx.append("  Appointments data unavailable\n"); }

            return ctx.toString();
        }

        // No specific patient — show general data

        // PATIENTS summary
        if (hasPatient || loadAll) {
            if (!perm.seesPatients()) ctx.append("PATIENTS").append(HIDDEN);
            else try {
                long total = patientRepo.count();
                ctx.append("PATIENTS: Total registered = ").append(total).append("\n");
                if (searchTerm != null && !matchedPatients.isEmpty()) {
                    ctx.append("Matching patients for '").append(searchTerm).append("':\n");
                    matchedPatients.stream().limit(5).forEach(p -> ctx
                        .append("  - ").append(safe(p.getTitle())).append(" ")
                        .append(safe(p.getFirstName())).append(" ").append(safe(p.getLastName()))
                        .append(" | MRN: ").append(safe(p.getMrn()))
                        .append(" | DOB: ").append(safe(p.getDateOfBirth()))
                        .append(" | Phone: ").append(safe(p.getPhone()))
                        .append(" | Status: ").append(safe(p.getStatus())).append("\n"));
                } else if (searchTerm != null) {
                    ctx.append("No patient found matching '").append(searchTerm).append("'\n");
                }
            } catch (Exception e) {
                ctx.append("PATIENTS: Data unavailable\n");
            }
        }

        // APPOINTMENTS TODAY
        if (hasAppoint || loadAll) {
            if (!perm.seesAppointments()) ctx.append("APPOINTMENTS TODAY").append(HIDDEN);
            else try {
                LocalDate today = LocalDate.now();
                List<Appointment> appts = appointmentRepo.findByAppointmentDateOrderById(today);
                ctx.append("APPOINTMENTS TODAY (").append(today).append("): ").append(appts.size()).append(" total\n");
                appts.stream().limit(10).forEach(a -> {
                    String patName = a.getPatient() != null
                            ? safe(a.getPatient().getFirstName()) + " " + safe(a.getPatient().getLastName()) : "?";
                    String docName = a.getDoctor() != null
                            ? "Dr. " + safe(a.getDoctor().getFirstName()) + " " + safe(a.getDoctor().getLastName()) : "?";
                    ctx.append("  - ").append(safe(a.getAppointmentTime()))
                       .append(" | ").append(patName)
                       .append(" → ").append(docName)
                       .append(" | Status: ").append(safe(a.getStatus())).append("\n");
                });
            } catch (Exception e) {
                ctx.append("APPOINTMENTS: Data unavailable\n");
            }
        }

        // LAB ORDERS
        if (hasLab || loadAll) {
            if (!perm.seesLabResults()) ctx.append("LAB ORDERS").append(HIDDEN);
            else try {
                List<LabOrder> orders = labRepo.findAllByOrderByIdDesc();
                int limit = loadAll ? 5 : 15;
                ctx.append("RECENT LAB ORDERS (").append(Math.min(orders.size(), limit)).append(" shown):\n");
                Function<LabOrder, String> written = catalogue.written();
                orders.stream().limit(limit).forEach(o -> {
                    String patName = o.getPatient() != null
                            ? safe(o.getPatient().getFirstName()) + " " + safe(o.getPatient().getLastName()) : "?";
                    ctx.append("  - ").append(safe(o.getOrderNumber()))
                       .append(" | ").append(patName)
                       .append(" | ").append(safe(o.getTestName()))
                       .append(" | Status: ").append(safe(o.getStatus()))
                       .append(" | Result: ").append(o.getResult() != null ? written.apply(o) : "pending")
                       .append(" [Ref: ").append(o.getReferenceRange() != null ? o.getReferenceRange() : "N/A").append("]\n");
                });
            } catch (Exception e) {
                ctx.append("LAB ORDERS: Data unavailable\n");
            }
        }

        // RADIOLOGY
        if (hasRadiology || loadAll) {
            if (!perm.seesImaging()) ctx.append("RADIOLOGY").append(HIDDEN);
            else try {
                List<RadiologyOrder> orders = radiologyRepo.findAllByOrderByIdDesc();
                int limit = loadAll ? 5 : 10;
                ctx.append("RECENT RADIOLOGY (").append(Math.min(orders.size(), limit)).append(" shown):\n");
                orders.stream().limit(limit).forEach(o -> {
                    String patName = o.getPatient() != null
                            ? safe(o.getPatient().getFirstName()) + " " + safe(o.getPatient().getLastName()) : "?";
                    ctx.append("  - ").append(patName)
                       .append(" | ").append(safe(o.getModality())).append(" ").append(safe(o.getProcedure()))
                       .append(" | Status: ").append(safe(o.getStatus()))
                       .append(" | Impression: ").append(o.getImpression() != null ? o.getImpression() : "pending")
                       .append("\n");
                });
            } catch (Exception e) {
                ctx.append("RADIOLOGY: Data unavailable\n");
            }
        }

        if (ctx.isEmpty()) ctx.append("General HIS query.\n");
        return ctx.toString();
    }

    private String safe(Object val) {
        return val != null ? val.toString() : "";
    }

    // Parse prescription field — may be a JSON array of drug objects or plain text
    private String parsePrescriptionLines(String raw) {
        if (raw == null || raw.isBlank()) return "- As per clinical assessment\n";
        String trimmed = raw.trim();
        if (trimmed.startsWith("[")) {
            // JSON array: [{drugName, strength, quantity, directions, indication}, ...]
            try {
                List<?> drugs = objectMapper.readValue(trimmed, List.class);
                StringBuilder sb = new StringBuilder();
                for (Object obj : drugs) {
                    if (obj instanceof Map<?,?> drug) {
                        String name      = safe(drug.get("drugName"));
                        String strength  = safe(drug.get("strength"));
                        String qty       = safe(drug.get("quantity"));
                        String dir       = safe(drug.get("directions"));
                        String duration  = safe(drug.get("duration"));
                        String indication = safe(drug.get("indication"));
                        StringBuilder line = new StringBuilder("- ").append(name);
                        if (!strength.isEmpty())   line.append(" ").append(strength);
                        if (!qty.isEmpty())         line.append(" | Qty: ").append(qty);
                        if (!dir.isEmpty())         line.append(" | ").append(dir);
                        if (!duration.isEmpty())    line.append(" | ").append(duration);
                        if (!indication.isEmpty())  line.append(" — ").append(indication);
                        sb.append(line).append("\n");
                    }
                }
                return sb.length() > 0 ? sb.toString() : "- As per clinical assessment\n";
            } catch (Exception ignored) {}
        }
        // Plain text — split by newline
        StringBuilder sb = new StringBuilder();
        for (String line : trimmed.split("\n")) {
            if (!line.isBlank()) sb.append("- ").append(line.trim()).append("\n");
        }
        return sb.length() > 0 ? sb.toString() : "- As per clinical assessment\n";
    }

    // Extract name or MRN from message — handles titles, varied phrasing
    private String extractSearchTerm(String message) {
        // MRN pattern: MRN20240101001 or MRN: 20240101001
        Matcher mrn = Pattern.compile("\\bMRN[\\s:]*([A-Z0-9]+)", Pattern.CASE_INSENSITIVE).matcher(message);
        if (mrn.find()) return mrn.group(1);

        // Quoted name: "Rubun Parker"
        Matcher quoted = Pattern.compile("\"([^\"]+)\"").matcher(message);
        if (quoted.find()) return quoted.group(1);

        // Title + name: Mr Rubun Parker, Mrs Jane Doe, Dr Smith
        Matcher titled = Pattern.compile(
                "\\b(?:Mr|Mrs|Ms|Dr|Prof|Master|Baby)\\.?\\s+([A-Za-z]+(?:\\s+[A-Za-z]+)?)",
                Pattern.CASE_INSENSITIVE).matcher(message);
        if (titled.find()) return titled.group(1);

        // "patient/for/about/of/show <Name>"
        Matcher prep = Pattern.compile(
                "\\b(?:patient|for|about|of|show|find|get|lookup)\\s+([A-Za-z]+(?:\\s+[A-Za-z]+)?)",
                Pattern.CASE_INSENSITIVE).matcher(message);
        if (prep.find()) return prep.group(1);

        // Two consecutive capitalised words not at start of sentence (likely a name)
        Matcher caps = Pattern.compile("(?<![.!?]\\s)\\b([A-Z][a-z]{2,}\\s+[A-Z][a-z]{2,})\\b").matcher(message);
        if (caps.find()) return caps.group(1);

        return null;
    }

    // ── Call AWS Bedrock ──────────────────────────────────────
    private String callBedrock(String systemPrompt, List<Map<String, String>> messages) throws Exception {
        BedrockRuntimeClient client = BedrockRuntimeClient.builder()
                .region(Region.of(region))
                .credentialsProvider(StaticCredentialsProvider.create(
                        AwsBasicCredentials.create(accessKeyId, secretAccessKey)))
                .build();

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("anthropic_version", "bedrock-2023-05-31");
        payload.put("max_tokens", 1024);
        payload.put("system", systemPrompt);
        payload.put("messages", messages);

        InvokeModelResponse response = client.invokeModel(InvokeModelRequest.builder()
                .modelId(modelId)
                .contentType("application/json")
                .accept("application/json")
                .body(SdkBytes.fromUtf8String(objectMapper.writeValueAsString(payload)))
                .build());

        client.close();

        Map<?, ?> parsed = objectMapper.readValue(response.body().asUtf8String(), Map.class);
        List<?> content = (List<?>) parsed.get("content");
        if (content != null && !content.isEmpty()) {
            return (String) ((Map<?, ?>) content.get(0)).get("text");
        }
        return "I could not generate a response. Please try again.";
    }
}
