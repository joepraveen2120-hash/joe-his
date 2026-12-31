package com.joe.his.service;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.ipd.DischargeSummary;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.mrd.*;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.*;
import com.joe.his.repository.emergency.EmergencyVisitRepository;
import com.joe.his.repository.icu.IcuFlowsheetRepository;
import com.joe.his.repository.icu.IcuStayRepository;
import com.joe.his.repository.ipd.*;
import com.joe.his.repository.mrd.*;
import com.joe.his.repository.ot.*;
import com.joe.his.security.PermissionGuard;
import com.joe.his.util.*;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

import static com.joe.his.util.BodyMapper.*;

/** The file of a discharged patient: received → checked → coded → audited → archived, plus issue and return. */
@Service
@RequiredArgsConstructor
@Transactional
public class MrdService {

    private static final String LOG = "MRD";
    private static final int RETENTION_YEARS = 5, RETENTION_YEARS_MLC = 10;
    private static final Set<String> CODE_KINDS = Set.of("PRIMARY", "SECONDARY", "COMPLICATION", "PROCEDURE", "CAUSE_OF_DEATH");

    private final MedicalRecordFileRepository fileRepo;
    private final MrdChecklistItemRepository itemRepo;
    private final MrdCodeRepository codeRepo;
    private final MrdMovementRepository movementRepo;
    private final AdmissionRepository admissionRepo;
    private final BedRepository bedRepo;
    private final DischargeSummaryRepository summaryRepo;
    private final IpdEncounterRepository encounterRepo;
    private final DoctorRoundRepository roundRepo;
    private final ProgressNoteRepository noteRepo;
    private final NursingAssessmentRepository assessmentRepo;
    private final IpdVitalsRepository vitalsRepo;
    private final MedicationAdministrationRepository marRepo;
    private final LabOrderRepository labRepo;
    private final RadiologyOrderRepository radiologyRepo;
    private final OtProcedureRepository procedureRepo;
    private final OtConsentRepository consentRepo;
    private final OtAnesthesiaRepository anaesthesiaRepo;
    private final OtOperativeNoteRepository operativeNoteRepo;
    private final IcuStayRepository icuStayRepo;
    private final IcuFlowsheetRepository flowsheetRepo;
    private final EmergencyVisitRepository emergencyRepo;
    private final Locks locks;
    private final ActivityService activity;
    private final PermissionGuard perm;

    // ── Creation ──────────────────────────────────────────────────────────────

    /** A case that the emergency department reported to the police stays one, whatever the ward ticked at the discharge. */
    public MedicalRecordFile createFor(Admission a, boolean marked) {
        boolean medicoLegal = marked || emergencyRepo.existsByAdmissionIdAndMedicoLegalTrue(a.getId());
        return fileRepo.findByAdmissionId(a.getId()).orElseGet(() -> {
            MedicalRecordFile f = new MedicalRecordFile();
            f.setFileNumber(Numbers.temporary());
            f.setAdmission(a);
            f.setMedicoLegal(medicoLegal);
            f.setRetentionYears(medicoLegal ? RETENTION_YEARS_MLC : RETENTION_YEARS);
            fileRepo.save(f);
            f.setFileNumber(Numbers.of("MRD", f.getId()));
            checkDocuments(f);
            activity.log(LOG, f.getId(), "File opened", "Awaiting the paper file of " + a.getAdmissionNumber());
            return f;
        });
    }

    /** Opens files for patients who were discharged before this module existed. */
    public int sync() {
        locks.task(2);
        List<Admission> missing = fileRepo.findDischargedWithoutFile();
        missing.forEach(a -> createFor(a, false));
        return missing.size();
    }

    // ── Document checklist ────────────────────────────────────────────────────

    /** Compares the file with what the software recorded. Items staff changed by hand are left alone. */
    public void checkDocuments(MedicalRecordFile f) {
        Admission a = f.getAdmission();
        Long id = a.getId();
        LocalDateTime from = a.getAdmissionDate(), to = a.getDischargeDate() != null ? a.getDischargeDate() : HisClock.now();
        List<LabOrder> labs = labRepo.findByPatientIdOrderByIdDesc(a.getPatient().getId()).stream()
                .filter(o -> o.getStatus() != LabOrder.Status.REJECTED && within(o.getCreatedDate(), from, to)).toList();
        List<RadiologyOrder> scans = radiologyRepo.findByPatientIdOrderByIdDesc(a.getPatient().getId()).stream()
                .filter(o -> within(o.getCreatedDate(), from, to)).toList();
        boolean surgery = !procedureRepo.findByAdmissionIdOrderByCreatedDateDesc(id).isEmpty();
        var stays = icuStayRepo.findByAdmissionIdOrderByIdDesc(id).stream().filter(s -> s.getAdmittedAt() != null).toList();
        boolean died = "EXPIRED".equals(a.getDischargeType());
        String doctor = People.name(a.getDoctor());

        check(f, "Admission form and consent", "Admission", null, "Admission desk");
        if (!emergencyRepo.findByAdmissionIdOrderByIdDesc(id).isEmpty()) check(f, "Emergency record", "Clinical", true, "Casualty officer");
        check(f, "Doctor's initial assessment", "Clinical", !roundRepo.findByAdmissionIdOrderByRoundAtDescIdDesc(id).isEmpty() || encounterRepo.findByAdmissionId(id).isPresent(), doctor);
        check(f, "Progress notes", "Clinical", !noteRepo.findByAdmissionIdOrderByNoteAtDescIdDesc(id).isEmpty() || !roundRepo.findByAdmissionIdOrderByRoundAtDescIdDesc(id).isEmpty(), doctor);
        check(f, "Nursing assessment", "Nursing", !assessmentRepo.findByAdmissionIdOrderById(id).isEmpty(), "Ward nurse");
        check(f, "Vitals chart", "Nursing", !vitalsRepo.findByAdmissionIdOrderById(id).isEmpty(), "Ward nurse");
        check(f, "Medication record", "Nursing", !marRepo.findByAdmissionIdOrderById(id).isEmpty(), "Ward nurse");
        if (!labs.isEmpty()) check(f, "Laboratory reports", "Reports", labs.stream().allMatch(o -> o.getStatus() == LabOrder.Status.RELEASED), "Laboratory");
        if (!scans.isEmpty()) check(f, "Radiology reports", "Reports", scans.stream().allMatch(o -> Set.of(RadiologyOrder.Status.APPROVED, RadiologyOrder.Status.DELIVERED).contains(o.getStatus())), "Radiology");
        if (surgery) {
            check(f, "Surgical consent", "Surgery", !consentRepo.findByAdmissionIdOrderByCreatedDateDesc(id).isEmpty(), "OT nurse");
            check(f, "Anaesthesia record", "Surgery", !anaesthesiaRepo.findByAdmissionIdOrderByCreatedDateDesc(id).isEmpty(), "Anaesthetist");
            check(f, "Operative note", "Surgery", !operativeNoteRepo.findByAdmissionIdOrderByCreatedDateDesc(id).isEmpty(), "Surgeon");
        }
        if (!stays.isEmpty()) check(f, "ICU chart", "Critical care", stays.stream().anyMatch(s -> !flowsheetRepo.findByStayIdOrderByRecordedAtDescIdDesc(s.getId()).isEmpty()), "ICU nurse");
        check(f, died ? "Death summary" : "Discharge summary", "Discharge", summaryRepo.findByAdmissionId(id).isPresent(), doctor);
        if (died) check(f, "Death certificate copy", "Discharge", null, doctor);
        if (Boolean.TRUE.equals(f.getMedicoLegal())) check(f, "Police intimation (MLC)", "Legal", null, "Casualty officer");
    }

    /** @param found null when the software cannot know, so a person has to look in the file */
    private void check(MedicalRecordFile f, String document, String category, Boolean found, String responsible) {
        MrdChecklistItem i = itemRepo.findByFileIdOrderByIdAsc(f.getId()).stream().filter(x -> x.getDocument().equals(document)).findFirst()
                .orElseGet(() -> MrdChecklistItem.builder().file(f).document(document).category(category).source("SYSTEM").build());
        if ("MANUAL".equals(i.getSource())) return;
        i.setStatus(Boolean.TRUE.equals(found) ? "PRESENT" : "MISSING");
        i.setResponsible(responsible);
        i.setUpdatedAt(HisClock.now());
        itemRepo.save(i);
    }

    /** Looks again after a department has added what was missing. */
    public void recheck(Long fileId) { checkDocuments(editable(fileId)); }

    public void updateDocument(Long fileId, Long itemId, Map<String, Object> body) {
        editable(fileId);
        MrdChecklistItem i = itemRepo.findById(itemId).filter(x -> x.getFile().getId().equals(fileId)).orElseThrow(() -> ApiException.notFound("Document"));
        String status = required(body, "status", "Status");
        if (!Set.of("PRESENT", "MISSING", "NOT_APPLICABLE").contains(status)) throw ApiException.badRequest("Unknown status");
        i.setStatus(status);
        i.setSource("MANUAL");
        if (body.containsKey("remarks")) i.setRemarks(str(body, "remarks"));
        i.setUpdatedBy(perm.currentName());
        i.setUpdatedAt(HisClock.now());
        activity.log(LOG, fileId, i.getDocument() + ": " + status.toLowerCase().replace('_', ' '), i.getRemarks());
    }

    public void addDocument(Long fileId, Map<String, Object> body) {
        MedicalRecordFile f = editable(fileId);
        itemRepo.save(MrdChecklistItem.builder().file(f).document(required(body, "document", "Document")).category("Other").source("MANUAL")
                .responsible(str(body, "responsible")).updatedBy(perm.currentName()).updatedAt(HisClock.now()).build());
    }

    // ── Stages ────────────────────────────────────────────────────────────────

    public MedicalRecordFile receive(Long fileId, Map<String, Object> body) {
        MedicalRecordFile f = locked(fileId);
        if (!"AWAITED".equals(f.getStatus())) throw ApiException.conflict("The file is already received");
        f.setHandedOverBy(required(body, "handedOverBy", "Handed over by"));
        f.setPageCount(id(body, "pageCount") != null ? id(body, "pageCount").intValue() : null);
        if (bool(body, "medicoLegal")) {
            f.setMedicoLegal(true);
            f.setRetentionYears(RETENTION_YEARS_MLC);
        }
        f.setReceivedBy(perm.currentName());
        f.setReceivedAt(HisClock.now());
        f.setStatus("RECEIVED");
        checkDocuments(f);
        suggestCode(f);
        activity.log(LOG, fileId, "File received", "From " + f.getHandedOverBy());
        return f;
    }

    private void suggestCode(MedicalRecordFile f) {
        if (!codeRepo.findByFileIdOrderByIdAsc(f.getId()).isEmpty()) return;
        Long id = f.getAdmission().getId();
        Optional<DischargeSummary> summary = summaryRepo.findByAdmissionId(id);
        String code = summary.map(DischargeSummary::getIcd10Code).filter(c -> !c.isBlank())
                .orElseGet(() -> encounterRepo.findByAdmissionId(id).map(e -> e.getIcd10Code()).orElse(null));
        if (code == null || code.isBlank()) return;
        String text = summary.map(DischargeSummary::getFinalDiagnosis).orElse(f.getAdmission().getFinalDiagnosis());
        codeRepo.save(MrdCode.builder().file(f).kind("PRIMARY").code(cut(code.trim(), 20)).description(cut(text, 255)).build());
    }

    public void addCode(Long fileId, Map<String, Object> body) {
        MedicalRecordFile f = editable(fileId);
        String kind = required(body, "kind", "Type");
        if (!CODE_KINDS.contains(kind)) throw ApiException.badRequest("Unknown type of code");
        if ("PRIMARY".equals(kind) && codeRepo.findByFileIdOrderByIdAsc(fileId).stream().anyMatch(c -> "PRIMARY".equals(c.getKind())))
            throw ApiException.conflict("There is already a primary diagnosis. Remove it first.");
        codeRepo.save(MrdCode.builder().file(f).kind(kind).code(cut(required(body, "code", "Code").toUpperCase(), 20)).description(cut(str(body, "description"), 255)).build());
    }

    public void removeCode(Long fileId, Long codeId) {
        editable(fileId);
        codeRepo.delete(codeRepo.findById(codeId).filter(c -> c.getFile().getId().equals(fileId)).orElseThrow(() -> ApiException.notFound("Code")));
    }

    public MedicalRecordFile finishCoding(Long fileId) {
        MedicalRecordFile f = locked(fileId);
        if (!"RECEIVED".equals(f.getStatus())) throw ApiException.conflict("Coding comes after the file is received");
        List<MrdCode> codes = codeRepo.findByFileIdOrderByIdAsc(fileId);
        if (codes.stream().noneMatch(c -> "PRIMARY".equals(c.getKind()))) throw ApiException.badRequest("Add the primary diagnosis code first");
        f.setCodedBy(perm.currentName());
        f.setCodedAt(HisClock.now());
        f.setStatus("CODED");
        activity.log(LOG, fileId, "Coding finished", codes.stream().map(MrdCode::getCode).collect(Collectors.joining(", ")));
        return f;
    }

    public MedicalRecordFile audit(Long fileId, Map<String, Object> body) {
        MedicalRecordFile f = locked(fileId);
        if (!"CODED".equals(f.getStatus())) throw ApiException.conflict("The audit comes after coding");
        List<String> missing = missing(fileId);
        if (!missing.isEmpty()) throw ApiException.conflict("Still missing: " + String.join(", ", missing));
        Long score = id(body, "auditScore");
        if (score == null || score < 0 || score > 100) throw ApiException.badRequest("Enter a score from 0 to 100");
        f.setAuditScore(score.intValue());
        f.setAuditRemarks(str(body, "auditRemarks"));
        f.setAuditedBy(perm.currentName());
        f.setAuditedAt(HisClock.now());
        f.setStatus("AUDITED");
        activity.log(LOG, fileId, "Audit passed", "Score " + score + "%");
        return f;
    }

    public MedicalRecordFile archive(Long fileId, Map<String, Object> body) {
        MedicalRecordFile f = locked(fileId);
        if (!"AUDITED".equals(f.getStatus())) throw ApiException.conflict("Audit the file before archiving it");
        f.setRack(required(body, "rack", "Rack"));
        f.setShelf(required(body, "shelf", "Shelf"));
        f.setBox(str(body, "box"));
        f.setScanned(bool(body, "scanned"));
        if (id(body, "retentionYears") != null) f.setRetentionYears(id(body, "retentionYears").intValue());
        LocalDate discharged = f.getAdmission().getDischargeDate() != null ? f.getAdmission().getDischargeDate().toLocalDate() : HisClock.today();
        f.setRetainUntil(discharged.plusYears(f.getRetentionYears()));
        f.setArchivedBy(perm.currentName());
        f.setArchivedAt(HisClock.now());
        f.setStatus("ARCHIVED");
        activity.log(LOG, fileId, "File archived", place(f) + ", keep until " + Dates.day(f.getRetainUntil()));
        return f;
    }

    // ── Issue and return ──────────────────────────────────────────────────────

    public void issue(Long fileId, Map<String, Object> body) {
        MedicalRecordFile f = locked(fileId);
        if (!"ARCHIVED".equals(f.getStatus())) throw ApiException.conflict("Only archived files can be issued");
        if (out(fileId).isPresent()) throw ApiException.conflict("The file is already out with " + out(fileId).get().getIssuedTo());
        String due = required(body, "dueBack", "Return date");
        if (LocalDate.parse(due).isBefore(HisClock.today())) throw ApiException.badRequest("The return date is in the past");
        MrdMovement m = movementRepo.save(MrdMovement.builder().file(f).issuedTo(required(body, "issuedTo", "Issued to")).department(str(body, "department"))
                .purpose(required(body, "purpose", "Purpose")).dueBack(LocalDate.parse(due)).issuedBy(perm.currentName()).issuedAt(HisClock.now()).build());
        activity.log(LOG, fileId, "File issued", "To " + m.getIssuedTo() + " for " + m.getPurpose() + ", due back " + Dates.day(m.getDueBack()));
    }

    public void returnFile(Long fileId, Map<String, Object> body) {
        locked(fileId);
        MrdMovement m = out(fileId).orElseThrow(() -> ApiException.conflict("The file is not out"));
        m.setReturnedAt(HisClock.now());
        m.setReturnedBy(perm.currentName());
        m.setConditionOnReturn(str(body, "conditionOnReturn"));
        activity.log(LOG, fileId, "File returned", m.getConditionOnReturn());
    }

    private Optional<MrdMovement> out(Long fileId) {
        return movementRepo.findByFileIdOrderByIdDesc(fileId).stream().filter(m -> m.getReturnedAt() == null).findFirst();
    }

    // ── Reading ───────────────────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public List<Map<String, Object>> worklist() {
        Map<Long, List<MrdChecklistItem>> missing = itemRepo.findByStatusOrderById("MISSING").stream().filter(MrdChecklistItem::getMandatory)
                .collect(Collectors.groupingBy(i -> i.getFile().getId()));
        Map<Long, MrdMovement> outside = movementRepo.findByReturnedAtIsNullOrderById().stream().collect(Collectors.toMap(m -> m.getFile().getId(), m -> m, (x, y) -> x));
        Map<Long, MrdCode> primary = codeRepo.findByKindOrderById("PRIMARY").stream().collect(Collectors.toMap(c -> c.getFile().getId(), c -> c, (x, y) -> x));
        return fileRepo.findAllByOrderByIdDesc().stream().map(f -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("file", f);
            row.put("missing", missing.getOrDefault(f.getId(), List.of()).stream().map(i -> Map.of("document", i.getDocument(), "responsible", Objects.requireNonNullElse(i.getResponsible(), ""))).toList());
            row.put("movement", outside.get(f.getId()));
            row.put("primaryCode", primary.get(f.getId()));
            return row;
        }).toList();
    }

    @Transactional(readOnly = true)
    public Map<String, Object> view(Long fileId) {
        MedicalRecordFile f = find(fileId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("file", f);
        out.put("documents", itemRepo.findByFileIdOrderByIdAsc(fileId));
        out.put("codes", codeRepo.findByFileIdOrderByIdAsc(fileId));
        out.put("movements", movementRepo.findByFileIdOrderByIdDesc(fileId));
        out.put("summary", summaryRepo.findByAdmissionId(f.getAdmission().getId()).orElse(null));
        out.put("timeline", activity.timeline(LOG, fileId));
        return out;
    }

    // ── Hospital statistics ───────────────────────────────────────────────────

    @Transactional(readOnly = true)
    public Map<String, Object> statistics(LocalDate from, LocalDate to) {
        LocalDateTime start = from.atStartOfDay(), end = to.plusDays(1).atStartOfDay();
        List<Admission> confirmed = admissionRepo.findAll().stream().filter(a -> a.getStatus() != Admission.Status.PENDING).toList();
        List<Admission> admitted = confirmed.stream().filter(a -> within(a.getAdmissionDate(), start, end)).toList();
        List<Admission> left = confirmed.stream().filter(a -> a.getDischargeDate() != null && within(a.getDischargeDate(), start, end)).toList();
        long deaths = left.stream().filter(MrdService::died).count();
        long beds = bedRepo.count(), days = Duration.between(start, min(end, HisClock.today().plusDays(1).atStartOfDay())).toDays();
        double bedDays = confirmed.stream().mapToDouble(a -> daysInside(a, start, end)).sum();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("admissions", admitted.size());
        out.put("discharges", left.size());
        out.put("deaths", deaths);
        out.put("deathRate", left.isEmpty() ? 0 : round(deaths * 100.0 / left.size()));
        out.put("averageStay", averageStay(left));
        out.put("beds", beds);
        out.put("occupancy", beds == 0 || days <= 0 ? 0 : round(bedDays * 100 / (beds * days)));
        out.put("byType", left.stream().collect(Collectors.groupingBy(a -> Objects.requireNonNullElse(a.getDischargeType(), "REGULAR"), Collectors.counting()))
                .entrySet().stream().map(e -> Map.of("name", e.getKey(), "count", e.getValue())).toList());

        Map<String, List<Admission>> inBySpecialty = admitted.stream().collect(Collectors.groupingBy(MrdService::specialty));
        Map<String, List<Admission>> outBySpecialty = left.stream().collect(Collectors.groupingBy(MrdService::specialty));
        Set<String> names = new TreeSet<>(inBySpecialty.keySet());
        names.addAll(outBySpecialty.keySet());
        out.put("bySpecialty", names.stream().map(n -> {
            List<Admission> d = outBySpecialty.getOrDefault(n, List.of());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("name", n);
            row.put("admissions", inBySpecialty.getOrDefault(n, List.of()).size());
            row.put("discharges", d.size());
            row.put("deaths", d.stream().filter(MrdService::died).count());
            row.put("averageStay", averageStay(d));
            return row;
        }).toList());

        Set<Long> ids = left.stream().map(Admission::getId).collect(Collectors.toSet());
        out.put("topDiagnoses", codeRepo.findByKindOrderById("PRIMARY").stream().filter(c -> ids.contains(c.getFile().getAdmission().getId()))
                .collect(Collectors.groupingBy(MrdCode::getCode)).values().stream()
                .map(l -> Map.<String, Object>of("code", l.get(0).getCode(), "description", Objects.requireNonNullElse(l.get(0).getDescription(), ""), "count", l.size()))
                .sorted(Comparator.comparing((Map<String, Object> m) -> (Integer) m.get("count")).reversed().thenComparing(m -> (String) m.get("code"))).limit(10).toList());
        return out;
    }

    private static double daysInside(Admission a, LocalDateTime start, LocalDateTime end) {
        LocalDateTime now = HisClock.now();
        LocalDateTime from = a.getAdmissionDate().isAfter(start) ? a.getAdmissionDate() : start;
        LocalDateTime to = min(min(a.getDischargeDate() != null ? a.getDischargeDate() : now, end), now);
        return to.isAfter(from) ? Duration.between(from, to).toMinutes() / 1440.0 : 0;
    }

    private static double averageStay(List<Admission> left) {
        return round(left.stream().mapToLong(a -> Math.max(1, Duration.between(a.getAdmissionDate().toLocalDate().atStartOfDay(), a.getDischargeDate().toLocalDate().atStartOfDay()).toDays())).average().orElse(0));
    }

    private static boolean died(Admission a) { return "EXPIRED".equals(a.getDischargeType()); }

    private static String specialty(Admission a) {
        Department d = a.getDepartment() != null ? a.getDepartment() : a.getDoctor().getDepartment();
        return d == null ? "General" : d.getName();
    }

    // ── Helpers ───────────────────────────────────────────────────────────────

    private List<String> missing(Long fileId) {
        return itemRepo.findByFileIdOrderByIdAsc(fileId).stream().filter(i -> i.getMandatory() && "MISSING".equals(i.getStatus())).map(MrdChecklistItem::getDocument).toList();
    }

    public MedicalRecordFile find(Long id) { return fileRepo.findById(id).orElseThrow(() -> ApiException.notFound("File")); }

    private MedicalRecordFile locked(Long id) {
        MedicalRecordFile f = find(id);
        return locks.patient(f.getAdmission().getPatient().getId(), f);
    }

    private MedicalRecordFile editable(Long id) {
        MedicalRecordFile f = locked(id);
        if (Set.of("AUDITED", "ARCHIVED").contains(f.getStatus())) throw ApiException.conflict("The file is audited and can no longer be changed");
        return f;
    }

    private static String place(MedicalRecordFile f) { return "Rack " + f.getRack() + ", shelf " + f.getShelf() + (f.getBox() != null ? ", box " + f.getBox() : ""); }

    private static boolean within(LocalDateTime t, LocalDateTime from, LocalDateTime to) { return t != null && !t.isBefore(from) && !t.isAfter(to); }

    private static LocalDateTime min(LocalDateTime a, LocalDateTime b) { return a.isBefore(b) ? a : b; }

    private static double round(double v) { return Math.round(v * 10) / 10.0; }

    private static String cut(String s, int max) { return s == null || s.length() <= max ? s : s.substring(0, max); }
}
