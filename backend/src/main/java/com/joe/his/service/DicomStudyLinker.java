package com.joe.his.service;

import com.joe.his.entity.patient.Patient;
import com.joe.his.entity.radiology.DicomConflict;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.DicomConflictRepository;
import com.joe.his.repository.RadiologyOrderRepository;
import com.joe.his.util.ApiException;
import com.joe.his.util.People;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.function.BiPredicate;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Decides which radiology order gets the images of an arriving study. Every way in uses this one rule: images are attached
 * automatically only when patient number and name fit and exactly one order is waiting for them. Everything else waits in
 * Radiology > Conflicts, where staff link it by hand.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class DicomStudyLinker {

    private static final Logger log = LoggerFactory.getLogger(DicomStudyLinker.class);

    private static final int LOCK = 4;
    private static final int NOTE_LENGTH = 500;

    private final RadiologyOrderRepository orderRepo;
    private final DicomConflictRepository conflictRepo;
    private final Locks locks;

    /** What the scanner wrote into the images, and where the files are. */
    public record Study(String uid, String path, String accessionNumber, String patientId, String patientName,
                        String modality, int imageCount) {
        public Study {
            uid = Objects.requireNonNull(clean(uid), "A study needs its number");
            accessionNumber = clean(accessionNumber);
            patientId = clean(patientId);
            patientName = clean(patientName);
            modality = clean(modality);
        }

        private boolean samePatientAs(DicomConflict c) {
            return Objects.equals(patientId, clean(c.getDicomPatientId())) && Objects.equals(patientName, clean(c.getDicomPatientName()));
        }

        private String patient() { return patientText(patientName == null ? "no name" : patientName.replace('^', ' ').trim(), patientId); }
    }

    /** The study is linked when there are no doubts, otherwise staff have to confirm them first. */
    public record ByHand(DicomConflict study, RadiologyOrder order, List<String> doubts) {}

    /** @return the order that has the images now, or empty when the study waits in Conflicts */
    public Optional<RadiologyOrder> arrived(Study s) {
        locks.task(LOCK);

        // Sent again, or its number was entered in the order before the images came
        List<RadiologyOrder> known = orderRepo.findByStudyInstanceUidOrderById(s.uid());
        if (!known.isEmpty()) {
            for (RadiologyOrder o : known) {
                if (!differs(o.getPatient(), s.patientId(), s.patientName()) || confirmedByHand(o, s)) return attach(o, s);
            }
            return waits(s, "PATIENT_MISMATCH", "This study is linked to order " + text(known.get(0)) + " of " + text(known.get(0).getPatient())
                    + ", but now came for " + s.patient() + ".");
        }
        if (s.patientId() == null) return waits(s, "NO_MATCH", "The scanner sent no patient number.");

        // The accession number is our order number when the scanner took it over: the order is certain, the patient is not
        Optional<RadiologyOrder> named = s.accessionNumber() == null ? Optional.empty() : orderRepo.findByOrderNumber(s.accessionNumber());
        if (named.isPresent()) {
            RadiologyOrder o = named.get();
            if (differs(o.getPatient(), s.patientId(), s.patientName())) {
                return waits(s, "PATIENT_MISMATCH", "Order " + text(o) + " is for " + text(o.getPatient()) + ", but the scanner sent " + s.patient() + ".");
            }
            return hasImages(o) ? waits(s, "NO_MATCH", "Order " + text(o) + " already has images of another study.") : attach(o, s);
        }

        List<RadiologyOrder> own = orderRepo.findByPatientMrnIgnoreCaseOrderByIdDesc(s.patientId());
        if (own.isEmpty()) return waits(s, "NO_MATCH", "There is no radiology order for patient number " + s.patientId() + ".");
        Patient patient = own.get(0).getPatient();
        if (differs(patient, s.patientId(), s.patientName())) {
            return waits(s, "PATIENT_MISMATCH", "The number belongs to " + text(patient) + ", but the scanner sent " + s.patient() + ".");
        }

        List<RadiologyOrder> sameKind = own.stream().filter(o -> sameModality(o.getModality(), s.modality())).toList();
        List<RadiologyOrder> open = sameKind.stream().filter(o -> !hasImages(o) && o.getStatus() != RadiologyOrder.Status.DELIVERED).toList();
        if (open.size() == 1) return attach(open.get(0), s);
        if (open.size() > 1) {
            return waits(s, "SEVERAL_ORDERS", open.size() + " open orders of " + text(patient) + " fit: "
                    + open.stream().map(DicomStudyLinker::text).collect(Collectors.joining(", ")) + ".");
        }
        String latest = sameKind.isEmpty() ? ""
                : " Order " + text(sameKind.get(0)) + (hasImages(sameKind.get(0)) ? " already has images of another study." : " is already delivered.");
        return waits(s, "NO_MATCH", text(patient) + " has no order waiting for " + (s.modality() == null ? "a study without modality" : s.modality() + " images") + "." + latest);
    }

    /** Links a waiting study to the order that staff chose. Whatever does not fit has to be confirmed first. */
    public ByHand linkByHand(Long conflictId, Long orderId, boolean confirmed, String user) {
        locks.task(LOCK);
        DicomConflict c = conflictRepo.findById(conflictId).orElseThrow(() -> ApiException.notFound("Study"));
        RadiologyOrder o = orderRepo.findById(orderId).orElseThrow(() -> ApiException.notFound("Order"));
        String uid = clean(c.getStudyInstanceUid());
        if (uid == null) throw ApiException.badRequest("This entry has no study number, so its images cannot be found. Send the study again.");
        List<RadiologyOrder> others = orderRepo.findByStudyInstanceUidOrderById(uid).stream().filter(x -> !x.getId().equals(orderId)).toList();

        List<String> doubts = new ArrayList<>();
        if (clean(c.getDicomPatientId()) == null) doubts.add("The scanner sent no patient number.");
        if (differs(o.getPatient(), clean(c.getDicomPatientId()), clean(c.getDicomPatientName()))) doubts.add("The patient details differ.");
        if (hasImages(o) && !uid.equals(o.getStudyInstanceUid())) doubts.add("Order " + text(o) + " already has images of another study. They will be replaced." + checkReport(o));
        for (RadiologyOrder x : others) doubts.add("The images are linked to order " + text(x) + " of " + text(x.getPatient()) + ". They will be taken off that order." + checkReport(x));
        if (!confirmed && !doubts.isEmpty()) return new ByHand(c, o, doubts);

        // The viewer finds images by study number, so a study can only belong to one order
        for (RadiologyOrder x : others) {
            x.setStudyInstanceUid(null);
            x.setStudyPath(null);
            x.setImageCount(null);
            x.setImagesArrivedAt(null);
            note(x, "Images moved to order " + o.getOrderNumber() + " by " + user);
        }
        if (confirmed) {
            note(o, "Force-linked from conflict #" + conflictId + " by " + user + ". DICOM PatientID=" + c.getDicomPatientId() + " Name=" + c.getDicomPatientName());
        }
        attach(o, uid, c.getStudyPath(), c.getImageCount());
        resolve(c, o, user);
        log.info("Conflict #{} resolved: study {} linked to order #{} by {} (confirmed={})", conflictId, uid, orderId, user, confirmed);
        return new ByHand(c, o, List.of());
    }

    // ── What fits ─────────────────────────────────────────────────────────────

    /** Something that is missing does not differ: only what the scanner did send can speak against the patient. */
    private static boolean differs(Patient p, String number, String name) {
        return number != null && !number.equalsIgnoreCase(p.getMrn()) || !nameFits(name, p);
    }

    /**
     * A second look beside the number, because a mistyped number is often the one of the next patient. Missing parts, initials,
     * another order and other spellings are fine, but every word of the shorter name needs its partner.
     */
    static boolean nameFits(String dicomName, Patient p) {
        List<String> sent = words(dicomName), ours = words(p.getFirstName(), p.getMiddleName(), p.getLastName());
        if (sent.isEmpty()) return true;
        List<String> fewer = sent.size() <= ours.size() ? sent : ours, more = fewer == sent ? ours : sent;
        int same = pairOff(fewer, more, (a, b) -> a.equals(b) || Math.min(a.length(), b.length()) > 2 && (a.startsWith(b) || b.startsWith(a)));
        pairOff(fewer, more, (a, b) -> a.charAt(0) == b.charAt(0));
        return same > 0 && fewer.isEmpty();
    }

    private static List<String> words(String... parts) {
        String all = Stream.of(parts).filter(Objects::nonNull).collect(Collectors.joining(" "));
        // José = JOSE, but the vowel signs of Indian scripts belong to the word
        String plain = Normalizer.normalize(all, Normalizer.Form.NFD).replaceAll("\\p{InCombiningDiacriticalMarks}", "").toLowerCase(Locale.ROOT);
        return Stream.of(plain.split("[^\\p{L}\\p{M}\\p{N}]+")).filter(w -> !w.isEmpty()).collect(Collectors.toCollection(ArrayList::new));
    }

    /** Takes every pair that fits out of both lists. @return the number of pairs */
    private static int pairOff(List<String> a, List<String> b, BiPredicate<String, String> fits) {
        int before = a.size();
        a.removeIf(x -> b.stream().filter(y -> fits.test(x, y)).findFirst().map(b::remove).isPresent());
        return before - a.size();
    }

    static boolean sameModality(String a, String b) {
        return clean(a) != null && clean(b) != null && modality(a).equals(modality(b));
    }

    /** Scanners send codes, orders have names: both become the name. */
    private static String modality(String codeOrName) {
        String m = codeOrName.trim().toUpperCase(Locale.ROOT);
        return switch (m) {
            case "CR", "DX", "DR", "RG"  -> "X-RAY";
            case "CT"                    -> "CT SCAN";
            case "MR"                    -> "MRI";
            case "US"                    -> "ULTRASOUND";
            case "MG"                    -> "MAMMOGRAPHY";
            case "PT", "PET", "PET-CT"   -> "PET SCAN";
            case "RF"                    -> "FLUOROSCOPY";
            case "NM"                    -> "NUCLEAR MEDICINE";
            case "XA"                    -> "ANGIOGRAPHY";
            case "BMD"                   -> "DEXA SCAN";
            case "EKG"                   -> "ECG";
            default                      -> m;
        };
    }

    /** The report form saves an empty study number when there are no images. */
    private static boolean hasImages(RadiologyOrder o) { return clean(o.getStudyInstanceUid()) != null; }

    private boolean confirmedByHand(RadiologyOrder o, Study s) {
        return conflictRepo.findAllByStudyInstanceUidOrderById(s.uid()).stream().anyMatch(c -> "RESOLVED".equals(c.getStatus()) && s.samePatientAs(c)
                && c.getLinkedOrder() != null && c.getLinkedOrder().getId().equals(o.getId()));
    }

    // ── What happens to the study ─────────────────────────────────────────────

    private Optional<RadiologyOrder> attach(RadiologyOrder o, Study s) {
        attach(o, s.uid(), s.path(), s.imageCount());
        // It may have waited until its order was entered
        pending(s).ifPresent(c -> resolve(c, o, "automatic"));
        log.info("Study {} linked to order #{}", s.uid(), o.getId());
        return Optional.of(o);
    }

    private void attach(RadiologyOrder o, String uid, String path, Integer imageCount) {
        o.setStudyInstanceUid(uid);
        o.setStudyPath(path);
        o.setImageCount(imageCount);
        o.setImagesArrivedAt(LocalDateTime.now());
        if (o.getStatus() == RadiologyOrder.Status.ORDERED || o.getStatus() == RadiologyOrder.Status.SCHEDULED) {
            o.setStatus(RadiologyOrder.Status.IN_PROGRESS);
        }
        orderRepo.save(o);
    }

    /** One row per study and patient: sent again it is updated, but keeps the time of its first arrival. */
    private Optional<RadiologyOrder> waits(Study s, String reason, String detail) {
        DicomConflict c = pending(s).orElseGet(() -> {
            DicomConflict n = new DicomConflict();
            n.setStudyInstanceUid(s.uid());
            n.setDicomPatientId(s.patientId());
            n.setDicomPatientName(s.patientName());
            n.setArrivedAt(LocalDateTime.now());
            return n;
        });
        c.setStudyPath(s.path());
        c.setAccessionNumber(s.accessionNumber());
        c.setModality(s.modality());
        c.setImageCount(s.imageCount());
        c.setConflictReason(reason);
        c.setConflictDetail(detail);
        conflictRepo.save(c);
        log.warn("Study {} waits in Conflicts: {}", s.uid(), reason);
        return Optional.empty();
    }

    private Optional<DicomConflict> pending(Study s) {
        return conflictRepo.findAllByStudyInstanceUidOrderById(s.uid()).stream().filter(c -> "PENDING".equals(c.getStatus()) && s.samePatientAs(c)).findFirst();
    }

    private void resolve(DicomConflict c, RadiologyOrder o, String user) {
        c.setStatus("RESOLVED");
        c.setLinkedOrder(o);
        c.setResolvedBy(user);
        c.setResolvedAt(LocalDateTime.now());
        conflictRepo.save(c);
    }

    // ── Texts ─────────────────────────────────────────────────────────────────

    private static void note(RadiologyOrder o, String text) {
        String all = clean(o.getVerificationNotes()) == null ? text : o.getVerificationNotes() + " | " + text;
        o.setVerificationNotes(all.length() > NOTE_LENGTH ? all.substring(0, NOTE_LENGTH) : all);
    }

    private static String checkReport(RadiologyOrder o) { return clean(o.getFindings()) == null ? "" : " Its report has to be checked."; }

    private static String text(RadiologyOrder o) { return o.getOrderNumber() + " " + o.getProcedure(); }

    private static String text(Patient p) { return patientText(People.name(p), p.getMrn()); }

    private static String patientText(String name, String number) { return name + " (" + (number == null ? "no number" : number) + ")"; }

    private static String clean(String s) { return s == null || s.isBlank() ? null : s.trim(); }
}
