package com.joe.his.service.icu;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.icu.*;
import com.joe.his.entity.master.Bed;
import com.joe.his.entity.user.AppUser.Role;
import com.joe.his.repository.*;
import com.joe.his.repository.icu.*;
import com.joe.his.security.PermissionGuard;
import com.joe.his.service.*;
import com.joe.his.service.billing.ChargeCollector;
import com.joe.his.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.stream.Collectors;

import static com.joe.his.util.BodyMapper.*;

/** ICU stay: bed request → acceptance → bedside chart → step-down, transfer or death. */
@Service
@RequiredArgsConstructor
@Transactional
public class IcuService {

    private static final String LOG = "ICU";
    private static final Set<String> ICU_WARDS = Set.of("ICU", "NICU");
    private static final Set<String> OUTCOMES = Set.of("STEP_DOWN", "TRANSFERRED_OUT", "DIED", "LAMA");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("dd MMM, hh:mm a", Locale.ENGLISH);

    private final IcuStayRepository stayRepo;
    private final IcuFlowsheetRepository flowsheetRepo;
    private final IcuVentilationRepository ventilationRepo;
    private final IcuInfusionRepository infusionRepo;
    private final IcuDeviceRepository deviceRepo;
    private final IcuScoreRepository scoreRepo;
    private final IcuAbgRepository abgRepo;
    private final IcuBundleRepository bundleRepo;
    private final IcuRoundRepository roundRepo;
    private final IcuCounsellingRepository counsellingRepo;
    private final AdmissionRepository admissionRepo;
    private final BedRepository bedRepo;
    private final DoctorRepository doctorRepo;
    private final BedService beds;
    private final Locks locks;
    private final ChargeCollector charges;
    private final DischargeService discharges;
    private final ActivityService activity;
    private final NotificationService notifications;
    private final PermissionGuard perm;
    private final BodyMapper mapper;

    // ── Request and decision ──────────────────────────────────────────────────

    public IcuStay request(Map<String, Object> body) {
        if (id(body, "admissionId") == null) throw ApiException.badRequest("Choose a patient");
        Admission a = admissionRepo.findById(id(body, "admissionId")).orElseThrow(() -> ApiException.notFound("Admission"));
        locks.patient(a.getPatient().getId(), a);
        if (!a.isInHouse()) throw ApiException.conflict("The patient is not admitted");
        if (stayRepo.findByAdmissionIdOrderByIdDesc(a.getId()).stream().anyMatch(s -> Set.of("REQUESTED", "ACTIVE").contains(s.getStatus())))
            throw ApiException.conflict("This patient already has an open ICU request or stay");
        required(body, "reason", "Reason for ICU care");
        IcuStay s = new IcuStay();
        for (String f : new String[] {"priority", "reason", "diagnosis", "supportNeeded", "requestedFrom", "requestedBy"})
            if (str(body, f) != null) mapper.apply(s, Map.of(f, str(body, f)));
        s.setAdmission(a);
        s.setStayNumber(Numbers.temporary());
        s.setRequestedAt(HisClock.now());
        if (s.getRequestedBy() == null) s.setRequestedBy(perm.currentName());
        if (s.getRequestedFrom() == null && a.getWard() != null) s.setRequestedFrom(a.getWard().getWardName());
        stayRepo.save(s);
        s.setStayNumber(Numbers.of("ICU", s.getId()));
        activity.log(LOG, s.getId(), "ICU bed requested", s.getReason());
        notifications.notifyRoles("ICU", "ICU_REQUEST", "ICU bed requested for " + People.name(a.getPatient()) + " (" + s.getPriority() + ")", s.getId(), Role.DOCTOR, Role.NURSE);
        return s;
    }

    public IcuStay accept(Long stayId, Map<String, Object> body) {
        IcuStay s = locked(stayId);
        if (!"REQUESTED".equals(s.getStatus())) throw ApiException.conflict("This request is already decided");
        if (id(body, "intensivistId") == null) throw ApiException.badRequest("Choose the intensivist in charge");
        Bed bed = beds.find(id(body, "bedId"));
        if (!isIcuBed(bed)) throw ApiException.badRequest("Choose a bed in an ICU ward");
        Admission a = s.getAdmission();
        s.setPreviousBed(a.getBed());
        beds.move(a, bed);
        s.setBed(bed);
        s.setIntensivist(doctorRepo.findById(id(body, "intensivistId")).orElseThrow(() -> ApiException.notFound("Doctor")));
        s.setIsolation(str(body, "isolation") != null ? str(body, "isolation") : "NONE");
        if (str(body, "codeStatus") != null) s.setCodeStatus(str(body, "codeStatus"));
        s.setStatus("ACTIVE");
        s.setDecisionBy(perm.currentName());
        s.setDecidedAt(HisClock.now());
        s.setAdmittedAt(HisClock.now());
        activity.log(LOG, stayId, "Admitted to ICU", bed.getWard().getWardName() + " " + bed.getBedNumber() + ", under " + People.name(s.getIntensivist()));
        return s;
    }

    public IcuStay decline(Long stayId, String reason) {
        IcuStay s = locked(stayId);
        if (!"REQUESTED".equals(s.getStatus())) throw ApiException.conflict("This request is already decided");
        s.setStatus("DECLINED");
        s.setDeclineReason(reason);
        s.setDecisionBy(perm.currentName());
        s.setDecidedAt(HisClock.now());
        activity.log(LOG, stayId, "Request declined", reason);
        return s;
    }

    // ── Chart entries ─────────────────────────────────────────────────────────

    public void addEntry(Long stayId, String section, Map<String, Object> body) {
        IcuStay s = active(stayId);
        switch (section) {
            case "flowsheet" -> {
                IcuFlowsheet f = entry(new IcuFlowsheet(), s, body, "map");
                f.setMap(IcuCalculator.map(f.getSystolic(), f.getDiastolic()));
                if (f.getHeartRate() == null && f.getSystolic() == null && f.getSpo2() == null) throw ApiException.badRequest("Enter at least heart rate, blood pressure or SpO₂");
                flowsheetRepo.save(f);
            }
            case "scores" -> {
                String type = required(body, "type", "Score");
                if (!(body.get("inputs") instanceof Map<?, ?> raw)) throw ApiException.badRequest("Fill in the score");
                Map<String, Object> inputs = new TreeMap<>();
                raw.forEach((k, v) -> inputs.put(String.valueOf(k), v));
                IcuScore score = entry(new IcuScore(), s, body, "inputs", "total", "interpretation");
                try { score.setTotal(IcuCalculator.score(type, inputs)); }
                catch (IllegalArgumentException e) { throw ApiException.badRequest(e.getMessage()); }
                Integer previous = scoreRepo.findByStayIdOrderByRecordedAtDescIdDesc(stayId).stream()
                        .filter(x -> x.getType().equals(type)).findFirst().map(IcuScore::getTotal).orElse(null);
                score.setInputs(mapper.toJson(inputs));
                score.setInterpretation(IcuCalculator.interpret(type, score.getTotal(), previous));
                scoreRepo.save(score);
            }
            case "abg" -> {
                for (String f : new String[] {"ph", "pco2", "hco3"}) required(body, f, f.equals("ph") ? "pH" : f.toUpperCase());
                IcuAbg g = entry(new IcuAbg(), s, body, "pfRatio", "anionGap", "interpretation");
                if (g.getPh() < 6.5 || g.getPh() > 8) throw ApiException.badRequest("pH must be between 6.5 and 8.0");
                IcuCalculator.interpret(g);
                abgRepo.save(g);
            }
            case "ventilation" -> {
                required(body, "event", "Event");
                required(body, "support", "Type of support");
                IcuVentilation v = ventilationRepo.save(entry(new IcuVentilation(), s, body));
                activity.log(LOG, stayId, "Respiratory support " + switch (v.getEvent()) { case "START" -> "started"; case "STOP" -> "stopped"; default -> "changed"; },
                        label(v.getSupport()) + (v.getMode() != null ? " " + v.getMode() : "") + (v.getFio2() != null ? ", FiO₂ " + v.getFio2() + "%" : ""));
            }
            case "infusions" -> {
                required(body, "drug", "Drug");
                IcuInfusion i = entry(new IcuInfusion(), s, body, "stoppedAt", "stoppedBy", "titrationLog");
                i.setTitrationLog(titration(i, "Started at"));
                infusionRepo.save(i);
            }
            case "devices" -> {
                required(body, "type", "Device");
                IcuDevice d = entry(new IcuDevice(), s, body, "removedAt", "removedBy", "removalReason");
                if (d.getInsertedAt() == null) d.setInsertedAt(d.getRecordedAt());
                if (d.getInsertedAt().isAfter(HisClock.now().plusMinutes(5))) throw ApiException.badRequest("Insertion time is in the future");
                deviceRepo.save(d);
            }
            case "bundles" -> {
                if (!(body.get("items") instanceof Map<?, ?> items) || items.isEmpty()) throw ApiException.badRequest("Fill in the checklist");
                IcuBundle b = entry(new IcuBundle(), s, body, "items", "compliance");
                long done = items.values().stream().filter(Boolean.TRUE::equals).count();
                long applicable = items.values().stream().filter(v -> v instanceof Boolean).count();
                if (applicable == 0) throw ApiException.badRequest("Mark at least one item");
                b.setItems(mapper.toJson(items));
                b.setCompliance((int) Math.round(done * 100.0 / applicable));
                bundleRepo.save(b);
            }
            case "rounds" -> {
                required(body, "plan", "Plan");
                IcuRound r = entry(new IcuRound(), s, body);
                Long doctorId = id(body, "doctorId");
                r.setDoctor(doctorId != null ? doctorRepo.findById(doctorId).orElse(s.getIntensivist()) : s.getIntensivist());
                roundRepo.save(r);
            }
            case "counselling" -> {
                required(body, "familyMember", "Family member");
                required(body, "discussion", "Discussion");
                IcuCounselling c = counsellingRepo.save(entry(new IcuCounselling(), s, body));
                if (c.getCodeStatus() != null && !c.getCodeStatus().equals(s.getCodeStatus())) {
                    activity.log(LOG, stayId, "Code status changed", label(s.getCodeStatus()) + " → " + label(c.getCodeStatus()) + ", discussed with " + c.getFamilyMember());
                    s.setCodeStatus(c.getCodeStatus());
                }
            }
            default -> throw ApiException.notFound("Section");
        }
    }

    private <T extends IcuEntry> T entry(T target, IcuStay s, Map<String, Object> body, String... computed) {
        mapper.apply(target, body, computed);
        target.setStay(s);
        if (target.getRecordedAt() == null) target.setRecordedAt(HisClock.now());
        if (target.getRecordedAt().isAfter(HisClock.now().plusMinutes(5))) throw ApiException.badRequest("The time is in the future");
        if (target.getRecordedBy() == null) target.setRecordedBy(perm.currentName());
        return target;
    }

    public void changeInfusion(Long stayId, Long infusionId, Map<String, Object> body) {
        active(stayId);
        IcuInfusion i = infusionRepo.findById(infusionId).orElseThrow(() -> ApiException.notFound("Infusion"));
        if (i.getStoppedAt() != null) throw ApiException.conflict("This infusion is already stopped");
        if (bool(body, "stop")) {
            i.setStoppedAt(HisClock.now());
            i.setStoppedBy(perm.currentName());
            i.setTitrationLog(i.getTitrationLog() + "\n" + titration(i, "Stopped at"));
        } else {
            mapper.apply(i, Map.of("rate", required(body, "rate", "New rate")));
            i.setTitrationLog(i.getTitrationLog() + "\n" + titration(i, "Rate changed to"));
        }
    }

    /** "27 Dec, 02:40 pm – Rate changed to 25 mcg/hour (Rekha Pawar)" */
    private String titration(IcuInfusion i, String action) {
        String rate = i.getRate() == null ? action.replaceAll(" (at|to)$", "")
                : action + " " + IcuCalculator.trim(i.getRate()) + " " + Objects.toString(i.getRateUnit(), "").trim();
        return HisClock.now().format(TIME).replace("AM", "am").replace("PM", "pm") + " – " + rate.trim() + " (" + perm.currentName() + ")";
    }

    public void removeDevice(Long stayId, Long deviceId, Map<String, Object> body) {
        active(stayId);
        IcuDevice d = deviceRepo.findById(deviceId).orElseThrow(() -> ApiException.notFound("Device"));
        if (d.getRemovedAt() != null) throw ApiException.conflict("This device is already removed");
        d.setRemovedAt(HisClock.now());
        d.setRemovedBy(perm.currentName());
        d.setRemovalReason(required(body, "removalReason", "Reason for removal"));
    }

    // ── End of stay ───────────────────────────────────────────────────────────

    public IcuStay end(Long stayId, Map<String, Object> body) {
        IcuStay s = active(stayId);
        String outcome = required(body, "outcome", "Outcome");
        if (!OUTCOMES.contains(outcome)) throw ApiException.badRequest("Unknown outcome");
        required(body, "transferSummary", "Summary");
        if (!"STEP_DOWN".equals(outcome) && !discharges.canStart(s.getAdmission().getId()))
            throw ApiException.conflict("A discharge is already in progress for this patient");
        String place = "";
        if ("STEP_DOWN".equals(outcome)) {
            Bed bed = beds.find(id(body, "bedId"));
            if (isIcuBed(bed)) throw ApiException.badRequest("Choose a ward bed, not an ICU bed");
            beds.move(s.getAdmission(), bed);
            place = bed.getWard().getWardName() + " " + bed.getBedNumber();
        }
        s.setOutcome(outcome);
        s.setTransferSummary(str(body, "transferSummary"));
        s.setTransferInstructions(str(body, "transferInstructions"));
        complete(s);
        activity.log(LOG, stayId, label(outcome), place);
        // The patient leaves the hospital: the discharge desk takes over from here
        if (!"STEP_DOWN".equals(outcome))
            discharges.start(s.getAdmission().getId(), new HashMap<>(Map.of(
                    "dischargeType", switch (outcome) { case "DIED" -> "EXPIRED"; case "LAMA" -> "AGAINST_MEDICAL_ADVICE"; default -> "TRANSFERRED"; },
                    "reason", str(body, "transferSummary"),
                    "orderedBy", People.name(s.getIntensivist()))));
        return s;
    }

    private void complete(IcuStay s) {
        s.setStatus("COMPLETED");
        s.setEndedAt(HisClock.now());
        s.setEndedBy(perm.currentName());
        infusionRepo.findByStayIdOrderByRecordedAtDescIdDesc(s.getId()).stream().filter(i -> i.getStoppedAt() == null).forEach(i -> {
            i.setStoppedAt(HisClock.now());
            i.setStoppedBy(perm.currentName());
        });
    }

    // ── Reading ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> worklist() {
        List<IcuStay> stays = stayRepo.findAllByOrderByIdDesc();
        List<Long> activeIds = stays.stream().filter(s -> "ACTIVE".equals(s.getStatus())).map(IcuStay::getId).toList();
        Map<Long, List<IcuFlowsheet>> vitals = byStay(flowsheetRepo, activeIds);
        Map<Long, List<IcuVentilation>> vents = byStay(ventilationRepo, activeIds);
        Map<Long, List<IcuInfusion>> infusions = byStay(infusionRepo, activeIds);
        Map<Long, List<IcuScore>> scores = byStay(scoreRepo, activeIds);
        return stays.stream().map(s -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("stay", s);
            if (activeIds.contains(s.getId())) {
                List<IcuFlowsheet> v = vitals.getOrDefault(s.getId(), List.of());
                row.put("vitals", v.isEmpty() ? null : v.get(0));
                row.put("alerts", IcuCalculator.alerts(v.isEmpty() ? null : v.get(0), v.size() > 1 ? v.get(1) : null, limits(s)));
                row.put("overdue", IcuCalculator.overdue(v.isEmpty() ? null : v.get(0), s.getAdmittedAt()));
                row.put("ventilation", vents.getOrDefault(s.getId(), List.of()).stream().findFirst().filter(x -> !"STOP".equals(x.getEvent())).orElse(null));
                row.put("vasopressors", infusions.getOrDefault(s.getId(), List.of()).stream()
                        .filter(i -> i.getStoppedAt() == null && "VASOPRESSOR".equals(i.getCategory())).count());
                row.put("sofa", scores.getOrDefault(s.getId(), List.of()).stream().filter(x -> "SOFA".equals(x.getType())).findFirst().orElse(null));
            }
            return row;
        }).toList();
    }

    private static <T extends IcuEntry> Map<Long, List<T>> byStay(IcuEntryRepository<T> repo, List<Long> ids) {
        return ids.isEmpty() ? Map.of() : repo.findByStayIdInOrderByRecordedAtDescIdDesc(ids).stream().collect(Collectors.groupingBy(e -> e.getStay().getId()));
    }

    /** Every ICU bed, free or not, for the bed board. */
    @Transactional(readOnly = true)
    public List<Bed> icuBeds() { return bedRepo.findAll().stream().filter(IcuService::isIcuBed).toList(); }

    @Transactional(readOnly = true)
    public Map<String, Object> view(Long stayId) {
        IcuStay s = find(stayId);
        List<IcuFlowsheet> flow = flowsheetRepo.findByStayIdOrderByRecordedAtDescIdDesc(stayId);
        List<IcuDevice> devices = deviceRepo.findByStayIdOrderByRecordedAtDescIdDesc(stayId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("stay", s);
        out.put("flowsheet", flow);
        out.put("scores", scoreRepo.findByStayIdOrderByRecordedAtDescIdDesc(stayId));
        out.put("abg", abgRepo.findByStayIdOrderByRecordedAtDescIdDesc(stayId));
        out.put("ventilation", ventilationRepo.findByStayIdOrderByRecordedAtDescIdDesc(stayId));
        out.put("infusions", infusionRepo.findByStayIdOrderByRecordedAtDescIdDesc(stayId));
        out.put("devices", devices);
        out.put("bundles", bundleRepo.findByStayIdOrderByRecordedAtDescIdDesc(stayId));
        out.put("rounds", roundRepo.findByStayIdOrderByRecordedAtDescIdDesc(stayId));
        out.put("counselling", counsellingRepo.findByStayIdOrderByRecordedAtDescIdDesc(stayId));
        out.put("timeline", activity.timeline(LOG, stayId));

        LocalDateTime end = s.getEndedAt() != null ? s.getEndedAt() : HisClock.now();
        List<IcuFlowsheet> lastDay = flow.stream().filter(f -> f.getRecordedAt().isAfter(end.minusHours(24))).toList();
        int in = lastDay.stream().mapToInt(f -> nz(f.getIntakeMl())).sum();
        int urine = lastDay.stream().mapToInt(f -> nz(f.getUrineMl())).sum();
        int other = lastDay.stream().mapToInt(f -> nz(f.getOtherOutputMl())).sum();
        Map<String, Object> summary = new LinkedHashMap<>();
        summary.put("alerts", "ACTIVE".equals(s.getStatus()) ? IcuCalculator.alerts(flow.isEmpty() ? null : flow.get(0), flow.size() > 1 ? flow.get(1) : null, limits(s)) : List.of());
        summary.put("overdue", "ACTIVE".equals(s.getStatus()) && IcuCalculator.overdue(flow.isEmpty() ? null : flow.get(0), s.getAdmittedAt()));
        summary.put("hours", s.getAdmittedAt() == null ? 0 : Duration.between(s.getAdmittedAt(), end).toHours());
        summary.put("ventilatorDays", s.getAdmittedAt() == null ? 0 : charges.ventilatorDays(s).size());
        summary.put("intake24h", in);
        summary.put("urine24h", urine);
        summary.put("output24h", urine + other);
        summary.put("balance24h", in - urine - other);
        out.put("summary", summary);
        out.put("limits", limits(s));
        return out;
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private IcuStay find(Long id) { return stayRepo.findById(id).orElseThrow(() -> ApiException.notFound("ICU stay")); }

    private IcuStay locked(Long id) {
        IcuStay s = find(id);
        return locks.patient(s.getAdmission().getPatient().getId(), s);
    }

    private IcuStay active(Long id) {
        IcuStay s = locked(id);
        if (!"ACTIVE".equals(s.getStatus())) throw ApiException.conflict("The patient is not in the ICU");
        return s;
    }

    private static IcuCalculator.Limits limits(IcuStay s) { return IcuCalculator.limits(s.getAdmission().getPatient().getDateOfBirth()); }

    private static boolean isIcuBed(Bed b) { return b.getWard() != null && ICU_WARDS.contains(b.getWard().getWardType()); }

    private static int nz(Integer v) { return v == null ? 0 : v; }

    private static String label(String key) {
        if (key == null) return "—";
        if (Set.of("NIV", "HFNC", "DNR", "DNI", "LAMA").contains(key)) return key;
        String s = key.replace('_', ' ').toLowerCase();
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }
}
