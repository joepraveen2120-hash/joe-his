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
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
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
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/chat")
@RequiredArgsConstructor
public class ChatController {

    private final ChatMessageRepository    chatRepo;
    private final PatientRepository        patientRepo;
    private final LabOrderRepository       labRepo;
    private final AppointmentRepository    appointmentRepo;
    private final RadiologyOrderRepository radiologyRepo;
    private final ConsultationRepository   consultationRepo;
    private final VitalsRepository         vitalsRepo;
    private final DoctorRepository         doctorRepo;

    @Value("${aws.accessKeyId}")     private String accessKeyId;
    @Value("${aws.secretAccessKey}") private String secretAccessKey;
    @Value("${aws.region}")          private String region;
    @Value("${aws.bedrock.modelId}") private String modelId;

    private final ObjectMapper objectMapper;

    // ── GET history ───────────────────────────────────────────
    @GetMapping("/history")
    public List<ChatMessage> history(@RequestParam Long userId) {
        return chatRepo.findByUserIdOrderByCreatedAtAsc(userId);
    }

    // ── DELETE clear history ──────────────────────────────────
    @DeleteMapping("/history")
    @Transactional
    public ResponseEntity<?> clear(@RequestParam Long userId) {
        chatRepo.deleteByUserId(userId);
        return ResponseEntity.ok(Map.of("cleared", true));
    }

    // ── POST send message ─────────────────────────────────────
    @PostMapping("/send")
    public ResponseEntity<?> send(@RequestBody Map<String, Object> body) {
        Long userId = body.get("userId") != null ? Long.valueOf(body.get("userId").toString()) : null;
        String userMessage = body.get("message") != null ? body.get("message").toString().trim() : null;

        if (userId == null || userMessage == null || userMessage.isBlank())
            return ResponseEntity.badRequest().body(Map.of("error", "userId and message are required"));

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

        // Book appointment intent — either fresh or continuing a booking conversation
        boolean freshBooking = lower.matches(".*\\b(book|schedule|create|make)\\b.*\\b(appointment|appt|visit|slot)\\b.*") ||
                               lower.matches(".*\\b(appointment|appt)\\b.*\\b(book|schedule|for|with)\\b.*");

        if (freshBooking || bookingInProgress) {
            // For continuations, reconstruct the full booking context from conversation history
            String fullContext = freshBooking ? userMessage : reconstructBookingContext(allHistory, userMessage);
            String reply = handleBookAppointment(fullContext);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // Generate prescription intent
        if (lower.matches(".*\\b(generate|create|print|write|show)\\b.*\\b(prescription|rx)\\b.*") ||
            lower.matches(".*\\bprescription\\b.*\\b(for|patient|generate|create)\\b.*")) {
            String reply = handleGeneratePrescription(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // Generate discharge summary intent
        if (lower.matches(".*\\b(generate|create|print|write|show)\\b.*\\b(discharge|summary|discharge summary)\\b.*") ||
            lower.matches(".*\\bdischarge summary\\b.*\\b(for|patient|generate|create)\\b.*")) {
            String reply = handleGenerateDischargeSummary(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // Generate lab report intent
        if (lower.matches(".*\\b(generate|create|write|produce)\\b.*\\b(lab|laboratory)\\b.*\\b(report|result|summary)\\b.*") ||
            lower.matches(".*\\blab report\\b.*\\b(generate|for|order|number)\\b.*")) {
            String reply = handleGenerateLabReport(userMessage);
            chatRepo.save(ChatMessage.builder().userId(userId).role("assistant").content(reply).build());
            return ResponseEntity.ok(Map.of("reply", reply));
        }

        // Generate radiology report intent
        if (lower.matches(".*\\b(generate|create|write|produce)\\b.*\\b(radiology|xray|x-ray|mri|ct|scan|imaging)\\b.*\\b(report|impression|summary)\\b.*") ||
            lower.matches(".*\\bradiology report\\b.*\\b(generate|for|order|number)\\b.*")) {
            String reply = handleGenerateRadiologyReport(userMessage);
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

            // Create appointment via repo
            Appointment appt = new Appointment();
            String dateStr = date.format(DateTimeFormatter.ofPattern("yyyyMMdd"));
            long count = appointmentRepo.count() + 1;
            appt.setAppointmentNumber(String.format("APT-%s-%04d", dateStr, count));
            appt.setPatient(patient);
            appt.setDoctor(doctor);
            if (doctor.getDepartment() != null) appt.setDepartment(doctor.getDepartment());
            appt.setAppointmentDate(date);
            appt.setAppointmentTime(time);
            appt.setVisitType("OPD");
            appt.setPriority("NORMAL");
            appt.setReasonForVisit(extractReason(message));
            appt.setStatus(Appointment.Status.BOOKED);
            Appointment saved = appointmentRepo.save(appt);

            return "✅ **Appointment Booked Successfully!**\n\n"
                + "• **Appointment #:** " + saved.getAppointmentNumber() + "\n"
                + "• **Patient:** " + patient.getFirstName() + " " + patient.getLastName() + " (MRN: " + patient.getMrn() + ")\n"
                + "• **Doctor:** Dr. " + doctor.getFirstName() + " " + doctor.getLastName() + "\n"
                + (doctor.getDepartment() != null ? "• **Department:** " + doctor.getDepartment().getName() + "\n" : "")
                + "• **Date:** " + date.format(DateTimeFormatter.ofPattern("dd MMM yyyy")) + "\n"
                + "• **Time:** " + time.format(DateTimeFormatter.ofPattern("hh:mm a")) + "\n"
                + "• **Status:** BOOKED\n\n"
                + "The appointment is now visible in the Appointments module.";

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
            List<Consultation> consults = consultationRepo.findByPatientIdOrderByConsultedAtDesc(p.getId());
            Consultation latest = consults.isEmpty() ? null : consults.get(0);

            // Get latest vitals
            List<Vitals> vitals = vitalsRepo.findByPatientIdOrderByRecordedAtDesc(p.getId());
            Vitals v = vitals.isEmpty() ? null : vitals.get(0);

            // Get latest doctor from appointment
            List<Appointment> appts = appointmentRepo.findByPatientId(p.getId());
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
                rx.append("**Note:** No consultation record found. Please create a consultation in OPD first.\n");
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

            List<Consultation> consults = consultationRepo.findByPatientIdOrderByConsultedAtDesc(p.getId());
            Consultation latest = consults.isEmpty() ? null : consults.get(0);
            List<Vitals> vitals = vitalsRepo.findByPatientIdOrderByRecordedAtDesc(p.getId());
            Vitals v = vitals.isEmpty() ? null : vitals.get(0);
            List<LabOrder> labs = labRepo.findByPatientIdOrderByIdDesc(p.getId());
            List<Appointment> appts = appointmentRepo.findByPatientId(p.getId());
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
                labs.stream().limit(5).forEach(o -> ds
                    .append("- ").append(safe(o.getTestName()))
                    .append(": ").append(o.getResult() != null ? o.getResult() + " " + safe(o.getUnit()) : "Pending")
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
                + "Result: " + safe(order.getResult()) + " " + safe(order.getUnit()) + "\n"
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
        if (lower.contains("tomorrow")) return today.plusDays(1);
        if (lower.contains("day after tomorrow")) return today.plusDays(2);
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
               "=== LIVE HOSPITAL DATA (fetched right now) ===\n" + context;
    }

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
        if (searchTerm != null) {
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
            try {
                List<LabOrder> labs = labRepo.findByPatientIdOrderByIdDesc(p.getId());
                ctx.append("LAB HISTORY (").append(labs.size()).append(" orders):\n");
                labs.stream().limit(10).forEach(o -> ctx
                    .append("  - ").append(safe(o.getOrderNumber()))
                    .append(" | ").append(safe(o.getTestName()))
                    .append(" | Status: ").append(safe(o.getStatus()))
                    .append(" | Result: ").append(o.getResult() != null ? o.getResult() : "pending")
                    .append(o.getUnit() != null ? " " + o.getUnit() : "")
                    .append(" [Ref: ").append(o.getReferenceRange() != null ? o.getReferenceRange() : "N/A").append("]")
                    .append(o.getRemarks() != null ? " — " + o.getRemarks() : "").append("\n"));
            } catch (Exception e) { ctx.append("  Lab data unavailable\n"); }

            // Radiology history
            try {
                List<RadiologyOrder> rads = radiologyRepo.findByPatientIdOrderByIdDesc(p.getId());
                ctx.append("RADIOLOGY HISTORY (").append(rads.size()).append(" orders):\n");
                rads.stream().limit(5).forEach(o -> ctx
                    .append("  - ").append(safe(o.getModality())).append(" ").append(safe(o.getProcedure()))
                    .append(" | Status: ").append(safe(o.getStatus()))
                    .append(" | Impression: ").append(o.getImpression() != null ? o.getImpression() : "pending").append("\n"));
            } catch (Exception e) { ctx.append("  Radiology data unavailable\n"); }

            // Consultation history
            try {
                List<Consultation> consults = consultationRepo.findByPatientIdOrderByConsultedAtDesc(p.getId());
                ctx.append("CONSULTATION HISTORY (").append(consults.size()).append(" visits):\n");
                consults.stream().limit(5).forEach(c -> ctx
                    .append("  - ").append(safe(c.getConsultedAt()))
                    .append(" | Assessment: ").append(safe(c.getAssessment()))
                    .append(" | Diagnosis: ").append(safe(c.getDiagnosisDescription()))
                    .append(" | Plan: ").append(safe(c.getTreatmentPlan())).append("\n"));
            } catch (Exception e) { ctx.append("  Consultation data unavailable\n"); }

            // Latest vitals
            try {
                List<Vitals> vitals = vitalsRepo.findByPatientIdOrderByRecordedAtDesc(p.getId());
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
            try {
                List<Appointment> appts = appointmentRepo.findByPatientId(p.getId());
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
            try {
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
            try {
                LocalDate today = LocalDate.now();
                List<Appointment> appts = appointmentRepo.findByAppointmentDate(today);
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
            try {
                List<LabOrder> orders = labRepo.findAllByOrderByIdDesc();
                int limit = loadAll ? 5 : 15;
                ctx.append("RECENT LAB ORDERS (").append(Math.min(orders.size(), limit)).append(" shown):\n");
                orders.stream().limit(limit).forEach(o -> {
                    String patName = o.getPatient() != null
                            ? safe(o.getPatient().getFirstName()) + " " + safe(o.getPatient().getLastName()) : "?";
                    ctx.append("  - ").append(safe(o.getOrderNumber()))
                       .append(" | ").append(patName)
                       .append(" | ").append(safe(o.getTestName()))
                       .append(" | Status: ").append(safe(o.getStatus()))
                       .append(" | Result: ").append(o.getResult() != null ? o.getResult() : "pending")
                       .append(o.getUnit() != null ? " " + o.getUnit() : "")
                       .append(" [Ref: ").append(o.getReferenceRange() != null ? o.getReferenceRange() : "N/A").append("]\n");
                });
            } catch (Exception e) {
                ctx.append("LAB ORDERS: Data unavailable\n");
            }
        }

        // RADIOLOGY
        if (hasRadiology || loadAll) {
            try {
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
