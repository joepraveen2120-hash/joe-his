package com.joe.his.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.bloodbank.BloodMatch;
import com.joe.his.entity.clinical.*;
import com.joe.his.entity.emergency.EmergencyObservation;
import com.joe.his.entity.emergency.EmergencyVisit;
import com.joe.his.entity.icu.IcuFlowsheet;
import com.joe.his.entity.icu.IcuStay;
import com.joe.his.entity.ipd.*;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.ot.OtProcedure;
import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.pharmacy.*;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.*;
import com.joe.his.repository.bloodbank.BloodMatchRepository;
import com.joe.his.repository.clinical.*;
import com.joe.his.repository.emergency.EmergencyObservationRepository;
import com.joe.his.repository.emergency.EmergencyVisitRepository;
import com.joe.his.repository.icu.IcuFlowsheetRepository;
import com.joe.his.repository.icu.IcuStayRepository;
import com.joe.his.repository.ipd.*;
import com.joe.his.repository.ot.OtProcedureRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.bloodbank.BloodRules;
import com.joe.his.service.lab.LabCatalogue;
import com.joe.his.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.joe.his.util.BodyMapper.*;

/** One patient's record across every specialty and visit. Mostly reads; it owns the problem and allergy lists. */
@Service
@RequiredArgsConstructor
@Transactional
public class EmrService {

    private final PatientRepository patientRepo;
    private final AppointmentRepository appointmentRepo;
    private final AdmissionRepository admissionRepo;
    private final ConsultationRepository consultationRepo;
    private final VitalsRepository vitalsRepo;
    private final IpdVitalsRepository ipdVitalsRepo;
    private final NursingAssessmentRepository assessmentRepo;
    private final DoctorRoundRepository roundRepo;
    private final DischargeSummaryRepository summaryRepo;
    private final LabOrderRepository labRepo;
    private final RadiologyOrderRepository radiologyRepo;
    private final OtProcedureRepository procedureRepo;
    private final IcuStayRepository icuStayRepo;
    private final IcuFlowsheetRepository flowsheetRepo;
    private final ReferralRepository referralRepo;
    private final PatientProblemRepository problemRepo;
    private final PatientAllergyRepository allergyRepo;
    private final MedicationAdministrationRepository marRepo;
    private final PharmacyOrderRepository pharmacyRepo;
    private final EmergencyVisitRepository emergencyRepo;
    private final EmergencyObservationRepository emergencySignsRepo;
    private final BloodMatchRepository bloodRepo;
    private final LabCatalogue catalogue;
    private final PermissionGuard perm;
    private final Locks locks;
    private final BodyMapper mapper;
    private final ObjectMapper json;

    // ── Patient list ──────────────────────────────────────────────────────────

    /** Patients with their last visit, most recent first. */
    @Transactional(readOnly = true)
    public List<Map<String, Object>> patients() {
        Map<Long, List<Appointment>> visits = appointmentRepo.findAll().stream().filter(EmrService::attended).collect(Collectors.groupingBy(a -> a.getPatient().getId()));
        Map<Long, List<Admission>> stays = admissionRepo.findAll().stream().filter(a -> a.getStatus() != Admission.Status.PENDING).collect(Collectors.groupingBy(a -> a.getPatient().getId()));
        // Specialists who only gave an opinion or treated the patient in the ICU count as well
        Map<Long, Set<String>> others = new HashMap<>();
        referralRepo.findAllByOrderByIdDesc().stream().filter(r -> "RESPONDED".equals(r.getStatus()))
                .forEach(r -> add(others.computeIfAbsent(r.getPatient().getId(), k -> new TreeSet<>()), r.getToDepartment()));
        icuStayRepo.findAllByOrderByIdDesc().stream().filter(i -> i.getIntensivist() != null)
                .forEach(i -> add(others.computeIfAbsent(i.getAdmission().getPatient().getId(), k -> new TreeSet<>()), i.getIntensivist().getDepartment()));
        Map<Long, List<EmergencyVisit>> emergencies = emergencyRepo.findAll().stream().collect(Collectors.groupingBy(v -> v.getPatient().getId()));
        Map<Long, List<String>> allergies = allergyRepo.findAll().stream().filter(a -> "ACTIVE".equals(a.getStatus()))
                .collect(Collectors.groupingBy(a -> a.getPatient().getId(), Collectors.mapping(PatientAllergy::getAllergen, Collectors.toList())));
        List<Map<String, Object>> rows = new ArrayList<>();
        for (Patient p : patientRepo.findAll()) {
            List<Appointment> v = visits.getOrDefault(p.getId(), List.of());
            List<Admission> s = stays.getOrDefault(p.getId(), List.of());
            Optional<Appointment> lastVisit = v.stream().max(Comparator.comparing(Appointment::getAppointmentDate).thenComparing(Appointment::getId));
            Optional<Admission> lastStay = s.stream().max(Comparator.comparing(Admission::getAdmissionDate));
            boolean stayIsLater = lastStay.isPresent() && (lastVisit.isEmpty() || !lastStay.get().getAdmissionDate().toLocalDate().isBefore(lastVisit.get().getAppointmentDate()));
            Set<String> specialties = new TreeSet<>(others.getOrDefault(p.getId(), Set.of()));
            v.forEach(a -> add(specialties, a.getDepartment() != null ? a.getDepartment() : a.getDoctor().getDepartment()));
            s.forEach(a -> add(specialties, a.getDepartment() != null ? a.getDepartment() : a.getDoctor().getDepartment()));
            // The newest first. One that led to a stay is part of that stay
            List<EmergencyVisit> came = emergencies.getOrDefault(p.getId(), List.of()).stream().sorted(Comparator.comparing(EmergencyVisit::getArrivedAt).reversed()).toList();
            LocalDate lastSeen = stayIsLater ? lastStay.get().getAdmissionDate().toLocalDate() : lastVisit.map(Appointment::getAppointmentDate).orElse(null);
            boolean emergencyIsLater = !came.isEmpty() && (lastSeen == null || came.get(0).getArrivedAt().toLocalDate().isAfter(lastSeen));
            if (!came.isEmpty()) specialties.add("Emergency");
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("patient", p);
            row.put("visits", v.size());
            row.put("emergencies", came.size());
            row.put("admissions", s.size());
            row.put("inHouse", s.stream().anyMatch(Admission::isInHouse));
            row.put("lastSeen", emergencyIsLater ? came.get(0).getArrivedAt().toLocalDate() : lastSeen);
            row.put("lastDoctor", emergencyIsLater ? People.name(came.get(0).getDoctor()) : stayIsLater ? People.name(lastStay.get().getDoctor()) : lastVisit.map(a -> People.name(a.getDoctor())).orElse(null));
            row.put("specialties", specialties);
            row.put("allergies", allergies.getOrDefault(p.getId(), List.of()));
            rows.add(row);
        }
        rows.sort(Comparator.comparing((Map<String, Object> r) -> (LocalDate) r.get("lastSeen"), Comparator.nullsFirst(Comparator.naturalOrder())).reversed());
        return rows;
    }

    private static void add(Set<String> names, Department d) { if (d != null) names.add(d.getName()); }

    // ── One record ────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> record(Long patientId) {
        Patient p = patientRepo.findById(patientId).orElseThrow(() -> ApiException.notFound("Patient"));
        List<Appointment> visits = appointmentRepo.findByPatientIdOrderById(patientId).stream().filter(EmrService::attended).toList();
        List<Admission> stays = admissionRepo.findByPatientIdOrderById(patientId).stream().filter(a -> a.getStatus() != Admission.Status.PENDING).toList();
        List<Consultation> consultations = consultationRepo.findByPatientIdOrderByConsultedAtDescIdDesc(patientId);
        List<Vitals> opdVitals = vitalsRepo.findByPatientIdOrderByRecordedAtDescIdDesc(patientId);
        List<LabOrder> labs = labRepo.findByPatientIdOrderByIdDesc(patientId);
        List<RadiologyOrder> scans = radiologyRepo.findByPatientIdOrderByIdDesc(patientId);
        List<Referral> referrals = referralRepo.findByPatientIdOrderByIdDesc(patientId);
        List<EmergencyVisit> emergencies = emergencyRepo.findByPatientIdOrderByArrivedAtDescIdDesc(patientId);
        List<BloodMatch> blood = bloodRepo.findByRequestPatientIdAndIssuedAtNotNullOrderByIssuedAtDescIdDesc(patientId).stream().filter(m -> m.getStartedAt() != null).toList();

        List<IpdVitals> ipdVitals = new ArrayList<>();
        List<DoctorRound> rounds = new ArrayList<>();
        List<OtProcedure> surgeries = new ArrayList<>();
        List<IcuStay> icuStays = new ArrayList<>();
        List<DischargeSummary> summaries = new ArrayList<>();
        List<String> recordedAllergies = new ArrayList<>(opdVitals.stream().map(Vitals::getAllergies).toList());
        for (Admission a : stays) {
            ipdVitals.addAll(ipdVitalsRepo.findByAdmissionIdOrderById(a.getId()));
            rounds.addAll(roundRepo.findByAdmissionIdOrderByRoundAtDescIdDesc(a.getId()));
            surgeries.addAll(procedureRepo.findByAdmissionIdOrderByCreatedDateDesc(a.getId()));
            icuStayRepo.findByAdmissionIdOrderByIdDesc(a.getId()).stream().filter(s -> s.getAdmittedAt() != null).forEach(icuStays::add);
            // A draft summary of a patient still in a bed is not part of the record yet
            if (!a.isInHouse()) summaryRepo.findByAdmissionId(a.getId()).ifPresent(summaries::add);
            assessmentRepo.findByAdmissionIdOrderById(a.getId()).forEach(n -> recordedAllergies.add(n.getAllergyDetails()));
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("patient", p);
        out.put("currentAdmission", stays.stream().filter(Admission::isInHouse).findFirst().orElse(null));
        out.put("allergies", allergyRepo.findByPatientIdOrderByStatusAscIdDesc(patientId));
        out.put("allergyNotes", allergyNotes(recordedAllergies));
        out.put("problems", problemRepo.findByPatientIdOrderByStatusAscIdDesc(patientId));
        out.put("appointments", visits);
        out.put("admissions", stays);
        out.put("consultations", consultations);
        List<PharmacyOrder> orders = pharmacyRepo.findByPatientIdOrderByIdDesc(patientId);
        out.put("medications", medications(consultations, summaries, Stream.concat(wardMedicines(stays, orders).stream(), emergencyMedicines(emergencies, orders).stream()).toList()));
        out.put("emergencies", emergencies);
        out.put("transfusions", blood.stream().map(EmrService::transfusion).toList());
        out.put("vitals", vitals(opdVitals, ipdVitals, icuStays.isEmpty() ? List.of() : flowsheetRepo.findByStayIdInOrderByRecordedAtDescIdDesc(icuStays.stream().map(IcuStay::getId).toList()),
                emergencies.isEmpty() ? List.of() : emergencySignsRepo.findByVisitIdInOrderByRecordedAtDescIdDesc(emergencies.stream().map(EmergencyVisit::getId).toList())));
        out.put("labs", labs.stream().map(EmrService::lab).toList());
        out.put("radiology", scans);
        out.put("surgeries", surgeries);
        out.put("icuStays", icuStays);
        out.put("dischargeSummaries", summaries);
        out.put("referrals", referrals);
        out.put("timeline", timeline(consultations, visits, stays, rounds, labs, catalogue.written(), scans, surgeries, icuStays, summaries, referrals, emergencies, blood));
        return out;
    }

    /** Only the allergies, for everybody who gives medicines or contrast medium: many of them may not open the clinical record. */
    @Transactional(readOnly = true)
    public Map<String, Object> allergies(Long patientId) {
        List<String> recorded = new ArrayList<>(vitalsRepo.findByPatientIdOrderByRecordedAtDescIdDesc(patientId).stream().map(Vitals::getAllergies).toList());
        admissionRepo.findByPatientIdOrderById(patientId).stream().filter(a -> a.getStatus() != Admission.Status.PENDING)
                .forEach(a -> assessmentRepo.findByAdmissionIdOrderById(a.getId()).forEach(n -> recorded.add(n.getAllergyDetails())));
        return Map.of("allergies", allergyRepo.findByPatientIdOrderByStatusAscIdDesc(patientId), "allergyNotes", allergyNotes(recorded));
    }

    private static List<String> allergyNotes(List<String> recorded) { return recorded.stream().filter(EmrService::isAllergy).map(String::trim).distinct().toList(); }

    /** Only what says nothing but "no allergy". A longer text such as "No drug allergies, peanuts" is shown, because it names one. */
    private static final Pattern NO_ALLERGY = Pattern.compile("(-+|nka|nkda|nkfa|n/?a|unknown|(none|nil|no|not)( (known|reported|recorded))?( (drug|food|medicine))?(( and| or|/) ?(drug|food|medicine))?( allerg(y|ies))?)\\.?");

    static boolean isAllergy(String text) {
        return text != null && !text.isBlank() && !NO_ALLERGY.matcher(text.trim().toLowerCase()).matches();
    }

    private static Map<String, Object> lab(LabOrder o) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", o.getId());
        m.put("orderNumber", o.getOrderNumber());
        m.put("testName", o.getTestName());
        m.put("testCategory", o.getTestCategory());
        m.put("status", o.getStatus());
        m.put("orderedAt", o.getCreatedDate());
        m.put("reportedAt", o.getReleasedAt() != null ? o.getReleasedAt() : o.getResultEnteredAt());
        // Results are shown only once the laboratory has released them
        boolean released = o.getStatus() == LabOrder.Status.RELEASED;
        m.put("result", released ? o.getResult() : null);
        m.put("unit", o.getUnit());
        m.put("referenceRange", o.getReferenceRange());
        m.put("critical", released && Boolean.TRUE.equals(o.getIsCritical()));
        return m;
    }

    /** Every reading from old to new. In the ICU the nurses write on the flow sheet only, so the latest values of such a patient stand there. */
    private static List<Map<String, Object>> vitals(List<Vitals> opd, List<IpdVitals> ipd, List<IcuFlowsheet> icu, List<EmergencyObservation> emergency) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Vitals v : opd) {
            Integer[] bp = bloodPressure(v.getBloodPressure());
            out.add(vital(v.getRecordedAt(), "OPD", bp[0], bp[1], v.getPulseRate(), v.getSpo2(), v.getTemperature(), v.getRespirationRate(), v.getWeight(), v.getBloodSugar()));
        }
        for (IpdVitals v : ipd)
            out.add(vital(v.getRecordedAt(), "IPD", v.getBloodPressureSystolic(), v.getBloodPressureDiastolic(), v.getPulse(), v.getSpo2(), v.getTemperature(), v.getRespiratoryRate(), v.getWeight(), v.getBloodSugar()));
        for (IcuFlowsheet v : icu)
            out.add(vital(v.getRecordedAt(), "ICU", v.getSystolic(), v.getDiastolic(), v.getHeartRate(), v.getSpo2(), v.getTemperature(), v.getRespiratoryRate(), null, v.getBloodSugar()));
        for (EmergencyObservation v : emergency)
            out.add(vital(v.getRecordedAt(), "EMERGENCY", v.getSystolic(), v.getDiastolic(), v.getPulse(), v.getSpo2(), v.getTemperature(), v.getRespiratoryRate(), v.getWeight(), v.getBloodSugar()));
        out.removeIf(m -> m.get("at") == null);
        out.sort(Comparator.comparing(m -> (LocalDateTime) m.get("at")));
        return out;
    }

    private static Map<String, Object> vital(LocalDateTime at, String source, Integer systolic, Integer diastolic, Integer pulse, Number spo2, Number temperature, Integer respiration, Number weight, Number sugar) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("at", at);
        m.put("source", source);
        m.put("systolic", systolic);
        m.put("diastolic", diastolic);
        m.put("pulse", pulse);
        m.put("spo2", spo2);
        m.put("temperature", temperature);
        m.put("respiratoryRate", respiration);
        m.put("weight", weight);
        m.put("bloodSugar", sugar);
        return m;
    }

    private static Integer[] bloodPressure(String text) {
        if (text == null || !text.trim().matches("\\d{2,3}\\s*/\\s*\\d{2,3}")) return new Integer[2];
        String[] p = text.trim().split("\\s*/\\s*");
        return new Integer[] {Integer.valueOf(p[0]), Integer.valueOf(p[1])};
    }

    /** One line for each medicine and dose the nurses gave in a stay. What only the pharmacy recorded follows without doses. */
    private List<Map<String, Object>> wardMedicines(List<Admission> stays, List<PharmacyOrder> orders) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Admission a : stays) {
            Set<String> names = new HashSet<>();
            marRepo.findByAdmissionIdOrderById(a.getId()).stream().filter(m -> m.getMedicationName() != null)
                    .collect(Collectors.groupingBy(m -> Arrays.asList(m.getMedicationName(), m.getDose(), m.getRoute()), LinkedHashMap::new, Collectors.toList()))
                    .forEach((medicine, doses) -> {
                        List<LocalDateTime> given = doses.stream().filter(d -> Set.of("ADMINISTERED", "COMPLETED").contains(d.getStatus()))
                                .map(d -> d.getAdministeredTime() != null ? d.getAdministeredTime() : d.getScheduledTime()).filter(Objects::nonNull).sorted().toList();
                        Map<String, Object> m = wardMedicine(a, medicine.get(0), medicine.get(1), medicine.get(2),
                                doses.stream().map(MedicationAdministration::getScheduledTime).filter(Objects::nonNull).min(Comparator.naturalOrder()).orElse(a.getAdmissionDate()));
                        m.put("doses", given.size());
                        m.put("lastGiven", given.isEmpty() ? null : given.get(given.size() - 1));
                        m.put("missed", doses.stream().filter(d -> Set.of("MISSED", "REFUSED", "HELD").contains(d.getStatus())).count());
                        names.add(medicine.get(0).toLowerCase());
                        out.add(m);
                    });
            LocalDateTime end = a.isInHouse() || a.getDischargeDate() == null ? HisClock.now() : a.getDischargeDate();
            for (PharmacyOrder o : orders) {
                if (o.getConsultationId() != null || o.getStatus() == PharmacyOrder.Status.CANCELLED || o.getCreatedDate().isBefore(a.getAdmissionDate()) || o.getCreatedDate().isAfter(end)) continue;
                for (PharmacyOrderItem i : o.getItems())
                    if (i.getMedicineName() != null && names.add(i.getMedicineName().toLowerCase()))
                        out.add(wardMedicine(a, i.getMedicineName(), i.getDose(), join(i.getFrequency(), i.getRoute()), o.getCreatedDate()));
            }
        }
        return out;
    }

    private static Map<String, Object> wardMedicine(Admission a, String name, String dose, String directions, LocalDateTime since) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("source", "WARD");
        m.put("date", since);
        m.put("doctor", People.name(a.getDoctor()));
        m.put("name", name);
        m.put("strength", dose);
        m.put("directions", directions);
        m.put("admissionNumber", a.getAdmissionNumber());
        m.put("current", a.isInHouse());
        return m;
    }

    private static Map<String, Object> transfusion(BloodMatch b) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", b.getId());
        m.put("requestId", b.getRequest().getId());
        m.put("reason", b.getRequest().getIndication());
        m.put("component", b.getUnit().getComponent());
        m.put("bloodGroup", b.getUnit().getBloodGroup());
        m.put("unitNumber", b.getUnit().getUnitNumber());
        m.put("startedAt", b.getStartedAt());
        m.put("startedBy", b.getStartedBy());
        m.put("endedAt", b.getEndedAt());
        m.put("volume", b.getVolumeGiven() != null ? b.getVolumeGiven() : b.getUnit().getVolume());
        m.put("reaction", b.getReactionAt() != null ? b.getReaction() : null);
        m.put("reactionNote", b.getReactionNote());
        return m;
    }

    /** What patients got along when they went home from the emergency department. */
    private static List<Map<String, Object>> emergencyMedicines(List<EmergencyVisit> visits, List<PharmacyOrder> orders) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (EmergencyVisit v : visits)
            orders.stream().filter(o -> o.getId().equals(v.getPrescriptionId()) && o.getStatus() != PharmacyOrder.Status.CANCELLED).flatMap(o -> o.getItems().stream()).forEach(i -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("source", "EMERGENCY");
                m.put("date", v.getDecidedAt());
                m.put("doctor", v.getDoctor() != null ? People.name(v.getDoctor()) : v.getDecidedBy());
                m.put("name", i.getMedicineName());
                m.put("strength", i.getDose());
                m.put("directions", Stream.of(i.getFrequency(), i.getDuration()).filter(x -> x != null && !x.isBlank()).collect(Collectors.joining(" | ")));
                m.put("indication", i.getInstructions());
                out.add(m);
            });
        return out;
    }

    /** Prescriptions from OPD, the medicines listed at each discharge, and those given in the ward or by the emergency department. */
    private List<Map<String, Object>> medications(List<Consultation> consultations, List<DischargeSummary> summaries, List<Map<String, Object>> others) {
        List<Map<String, Object>> out = new ArrayList<>(others);
        for (Consultation c : consultations) {
            for (Map<String, Object> rx : prescription(c.getPrescription())) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("source", "OPD");
                m.put("date", c.getConsultedAt());
                m.put("doctor", People.name(c.getDoctor()));
                m.put("name", rx.get("drugName"));
                m.put("strength", rx.get("strength"));
                m.put("directions", rx.get("directions"));
                m.put("indication", rx.get("indication"));
                out.add(m);
            }
        }
        for (DischargeSummary s : summaries) {
            if (s.getMedicationsOnDischarge() == null || s.getMedicationsOnDischarge().isBlank()) continue;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("source", "DISCHARGE");
            m.put("date", s.getDischargedAt());
            m.put("doctor", People.name(s.getAdmission().getDoctor()));
            m.put("text", s.getMedicationsOnDischarge());
            out.add(m);
        }
        out.sort(Comparator.comparing((Map<String, Object> m) -> (LocalDateTime) m.get("date"), Comparator.nullsFirst(Comparator.naturalOrder())).reversed());
        return out;
    }

    private List<Map<String, Object>> prescription(String text) {
        if (text == null || !text.trim().startsWith("[")) return List.of();
        try { return json.readValue(text, new TypeReference<>() {}); }
        catch (Exception e) { return List.of(); }   // older free-text prescriptions stay visible in the consultation itself
    }

    // ── Timeline ──────────────────────────────────────────────────────────────

    private static List<Map<String, Object>> timeline(List<Consultation> consultations, List<Appointment> visits, List<Admission> stays, List<DoctorRound> rounds, List<LabOrder> labs, Function<LabOrder, String> written,
                                                      List<RadiologyOrder> scans, List<OtProcedure> surgeries, List<IcuStay> icuStays, List<DischargeSummary> summaries, List<Referral> referrals, List<EmergencyVisit> emergencies, List<BloodMatch> blood) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (EmergencyVisit v : emergencies)
            out.add(event(v.getArrivedAt(), "EMERGENCY", "Emergency visit", join(v.getDiagnosis() != null ? v.getDiagnosis() : v.getComplaint(), v.getSummary()), People.name(v.getDoctor()), "Emergency"));
        for (BloodMatch m : blood) {
            String what = BloodRules.Component.of(m.getUnit().getComponent()).label;
            boolean reaction = m.getReactionAt() != null;
            out.add(event(m.getStartedAt(), "BLOOD", Character.toUpperCase(what.charAt(0)) + what.substring(1) + " given", join(m.getUnit().getBloodGroup() + ", unit " + m.getUnit().getUnitNumber(), reaction ? "Reaction: " + m.getReactionNote() : null), m.getStartedBy(), "Blood bank"));
        }
        Set<Long> consulted = new HashSet<>();
        for (Consultation c : consultations) {
            if (c.getAppointment() != null) consulted.add(c.getAppointment().getId());
            Department d = c.getDoctor() != null ? c.getDoctor().getDepartment() : null;
            out.add(event(c.getConsultedAt(), "OPD", "OPD consultation", join(c.getDiagnosisDescription(), c.getTreatmentPlan()), People.name(c.getDoctor()), d));
        }
        for (Appointment a : visits)
            if (!consulted.contains(a.getId()))
                out.add(event(a.getAppointmentDate().atTime(a.getAppointmentTime()), "OPD", "OPD visit", a.getReasonForVisit(), People.name(a.getDoctor()), a.getDepartment()));
        for (Admission a : stays)
            out.add(event(a.getAdmissionDate(), "ADMISSION", "Admitted" + (a.getWard() != null ? " to " + a.getWard().getWardName() : ""), a.getAdmissionReason(), People.name(a.getDoctor()), a.getDepartment()));
        for (DoctorRound r : rounds)
            out.add(event(r.getRoundAt(), "ROUND", "Ward round", join(r.getAssessment(), r.getPlan()), People.name(r.getDoctor()), r.getDoctor() != null ? r.getDoctor().getDepartment() : r.getAdmission().getDepartment()));
        for (LabOrder o : labs)
            if (o.getStatus() == LabOrder.Status.RELEASED)
                out.add(event(o.getReleasedAt() != null ? o.getReleasedAt() : o.getCreatedDate(), "LAB", o.getTestName(), written.apply(o), People.name(o.getDoctor()), "Laboratory"));
        for (RadiologyOrder o : scans)
            if (Set.of(RadiologyOrder.Status.APPROVED, RadiologyOrder.Status.DELIVERED).contains(o.getStatus()))
                out.add(event(o.getApprovedAt() != null ? o.getApprovedAt() : o.getCreatedDate(), "RADIOLOGY", o.getProcedure(), o.getImpression(), People.name(o.getRadiologist()), "Radiology"));
        for (OtProcedure s : surgeries)
            out.add(event(s.getStartTime() != null ? s.getStartTime() : s.getCreatedDate(), "SURGERY", s.getProcedureName(), s.getIntraOpFindings(), s.getPrimarySurgeon(), s.getAdmission().getDepartment()));
        for (IcuStay s : icuStays)
            out.add(event(s.getAdmittedAt(), "ICU", "Moved to ICU", s.getReason(), People.name(s.getIntensivist()), "Critical Care"));
        for (Referral r : referrals)
            if (r.getRespondedAt() != null)
                out.add(event(r.getRespondedAt(), "REFERRAL", r.getToDepartment().getName() + " opinion", join(r.getOpinion(), r.getRecommendations()), r.getRespondedBy(), r.getToDepartment()));
        for (DischargeSummary s : summaries)
            out.add(event(s.getDischargedAt(), "DISCHARGE", "Discharged", s.getFinalDiagnosis(), People.name(s.getAdmission().getDoctor()), s.getAdmission().getDepartment()));
        out.removeIf(e -> e.get("at") == null);
        out.sort(Comparator.comparing((Map<String, Object> e) -> (LocalDateTime) e.get("at")).reversed());
        return out;
    }

    private static Map<String, Object> event(LocalDateTime at, String type, String title, String details, String by, Object department) {
        Map<String, Object> e = new LinkedHashMap<>();
        e.put("at", at);
        e.put("type", type);
        e.put("title", title);
        e.put("details", details);
        e.put("by", by);
        e.put("department", department instanceof Department d ? d.getName() : department);
        return e;
    }

    private static String join(String a, String b) {
        return Stream.of(a, b).filter(s -> s != null && !s.isBlank()).collect(Collectors.joining(" · "));
    }

    private static boolean attended(Appointment a) {
        return Set.of(Appointment.Status.CHECKED_IN, Appointment.Status.IN_PROGRESS, Appointment.Status.COMPLETED).contains(a.getStatus());
    }

    // ── Problem and allergy lists ─────────────────────────────────────────────

    public void addProblem(Long patientId, Map<String, Object> body) {
        String problem = required(body, "problem", "Problem");
        PatientProblem p = mapper.apply(new PatientProblem(), body, "status", "resolvedDate", "recordedBy");
        p.setPatient(patientRepo.findById(patientId).orElseThrow(() -> ApiException.notFound("Patient")));
        if (p.getOnsetDate() != null && p.getOnsetDate().isAfter(HisClock.today())) throw ApiException.badRequest("The problem cannot start in the future");
        locks.patient(patientId);
        if (problemRepo.findByPatientIdOrderByStatusAscIdDesc(patientId).stream().anyMatch(x -> "ACTIVE".equals(x.getStatus()) && x.getProblem().trim().equalsIgnoreCase(problem.trim())))
            throw ApiException.conflict(problem.trim() + " is already on the problem list");
        p.setRecordedBy(perm.currentName());
        problemRepo.save(p);
    }

    public void setProblemResolved(Long patientId, Long problemId, boolean resolved) {
        PatientProblem p = problemRepo.findById(problemId).filter(x -> x.getPatient().getId().equals(patientId)).orElseThrow(() -> ApiException.notFound("Problem"));
        p.setStatus(resolved ? "RESOLVED" : "ACTIVE");
        p.setResolvedDate(resolved ? HisClock.today() : null);
    }

    public void addAllergy(Long patientId, Map<String, Object> body) {
        String allergen = required(body, "allergen", "Allergen");
        PatientAllergy a = mapper.apply(new PatientAllergy(), body, "status", "recordedBy");
        a.setPatient(patientRepo.findById(patientId).orElseThrow(() -> ApiException.notFound("Patient")));
        locks.patient(patientId);
        if (allergyRepo.findByPatientIdOrderByStatusAscIdDesc(patientId).stream().anyMatch(x -> "ACTIVE".equals(x.getStatus()) && x.getAllergen().trim().equalsIgnoreCase(allergen.trim())))
            throw ApiException.conflict(allergen.trim() + " is already on the allergy list");
        a.setRecordedBy(perm.currentName());
        allergyRepo.save(a);
    }

    public void setAllergyActive(Long patientId, Long allergyId, boolean active) {
        allergyRepo.findById(allergyId).filter(x -> x.getPatient().getId().equals(patientId)).orElseThrow(() -> ApiException.notFound("Allergy")).setStatus(active ? "ACTIVE" : "INACTIVE");
    }
}
