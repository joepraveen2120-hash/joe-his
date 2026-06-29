package com.joe.his.service;

import com.joe.his.entity.radiology.DicomConflict;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.DicomConflictRepository;
import com.joe.his.repository.RadiologyOrderRepository;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.*;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.*;

/**
 * Starts a DCMTK storescp process to receive DICOM C-STORE requests.
 * Polls the store directory every 15 s and auto-links arrived studies
 * to open RadiologyOrders by StudyInstanceUID or MRN + modality.
 *
 * Requires DCMTK installed (brew install dcmtk on Mac).
 * If storescp is not found, the service logs a warning and skips SCP startup
 * while the study-linker poll still runs (for manually copied files).
 */
@Service
public class DicomStorescpService {

    private static final Logger log = LoggerFactory.getLogger(DicomStorescpService.class);

    @Value("${dicom.scp.enabled:true}")
    private boolean enabled;

    @Value("${dicom.scp.port:11112}")
    private int scpPort;

    @Value("${dicom.scp.ae-title:JOE_HIS}")
    private String aeTitle;

    @Value("${dicom.store.dir:/tmp/dicom-store}")
    private String storeDir;

    @Value("${dcmtk.storescp.path:storescp}")
    private String storescpPath;

    private final RadiologyOrderRepository radRepo;
    private final DicomConflictRepository conflictRepo;

    private Process scpProcess;
    private final ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(2);
    // Studies already processed (linked or saved as conflict) — skip on future polls
    private final Set<String> processedStudies = ConcurrentHashMap.newKeySet();

    public DicomStorescpService(RadiologyOrderRepository radRepo,
                                DicomConflictRepository conflictRepo) {
        this.radRepo      = radRepo;
        this.conflictRepo = conflictRepo;
    }

    // ── Lifecycle ─────────────────────────────────────────────────────────────

    @PostConstruct
    public void start() {
        if (!enabled) {
            log.info("DICOM SCP disabled (dicom.scp.enabled=false)");
            return;
        }
        startProcess();
        scheduler.scheduleWithFixedDelay(this::ensureRunning, 30, 30, TimeUnit.SECONDS);
        scheduler.scheduleWithFixedDelay(this::linkNewStudies, 25, 15, TimeUnit.SECONDS);
        log.info("DICOM SCP service ready — store={} port={} ae={}", storeDir, scpPort, aeTitle);
    }

    @PreDestroy
    public void stop() {
        scheduler.shutdownNow();
        if (scpProcess != null && scpProcess.isAlive()) {
            scpProcess.destroy();
            log.info("storescp stopped");
        }
    }

    // ── Process management ────────────────────────────────────────────────────

    private void startProcess() {
        String exec = findExecutable(storescpPath);
        if (exec == null) {
            log.warn("storescp not found in PATH — C-STORE receiver not started. " +
                     "Install DCMTK: brew install dcmtk");
            return;
        }

        // Kill any orphaned storescp that may still hold the port (Windows-compatible)
        try {
            boolean isWindows = System.getProperty("os.name", "").toLowerCase().contains("win");
            ProcessBuilder pb = isWindows
                ? new ProcessBuilder("cmd", "/c",
                    "for /f \"tokens=5\" %a in ('netstat -ano ^| findstr :" + scpPort + "') do taskkill /F /PID %a 2>nul")
                : new ProcessBuilder("sh", "-c",
                    "lsof -ti:" + scpPort + " | xargs kill -9 2>/dev/null; true");
            pb.start().waitFor(3, java.util.concurrent.TimeUnit.SECONDS);
            Thread.sleep(500);
        } catch (Exception ignored) {}

        try { Files.createDirectories(Paths.get(storeDir)); } catch (IOException ignored) {}

        List<String> cmd = List.of(
            exec,
            "--aetitle",           aeTitle,
            "--output-directory",  storeDir,
            "-su",                 "st",    // sort into subfolders by StudyInstanceUID
            "-fe",                 ".dcm",  // filename extension
            "--accept-all",                 // accept any transfer syntax
            "-pm",                          // promiscuous: accept unknown SOP classes
            String.valueOf(scpPort)
        );

        try {
            File logFile = new File(System.getProperty("java.io.tmpdir"), "dicom-scp.log");
            scpProcess = new ProcessBuilder(cmd)
                .redirectErrorStream(true)
                .redirectOutput(ProcessBuilder.Redirect.appendTo(logFile))
                .start();
            log.info("storescp started — PID {} port {} ae={} log={}", scpProcess.pid(), scpPort, aeTitle, logFile);
        } catch (IOException e) {
            log.error("Failed to start storescp: {}", e.getMessage());
        }
    }

    private void ensureRunning() {
        if (scpProcess == null || !scpProcess.isAlive()) {
            log.warn("storescp not running — restarting");
            startProcess();
        }
    }

    // ── Study linker ──────────────────────────────────────────────────────────

    void linkNewStudies() {
        File root = new File(storeDir);
        File[] subdirs = root.listFiles(File::isDirectory);
        if (subdirs == null) return;

        for (File studyDir : subdirs) {
            String folderName = studyDir.getName();

            File[] dcmFiles = studyDir.listFiles(f -> f.getName().endsWith(".dcm"));
            if (dcmFiles == null || dcmFiles.length == 0) continue;

            // Wait 10 s of silence before processing (ensures transfer complete)
            long newest = Arrays.stream(dcmFiles).mapToLong(File::lastModified).max().orElse(0);
            if (System.currentTimeMillis() - newest < 10_000) continue;

            // Read tags first — the actual StudyInstanceUID in the DICOM file may differ from
            // the folder name (e.g. when tags were modified before sending via Joe DICOM).
            Map<Integer, String> tags = DicomTagReader.readTags(
                dcmFiles[0].toPath(),
                DicomTagReader.TAG_STUDY_INSTANCE_UID,
                DicomTagReader.TAG_ACCESSION_NUMBER,
                DicomTagReader.TAG_PATIENT_ID,
                DicomTagReader.TAG_PATIENT_NAME,
                DicomTagReader.TAG_MODALITY
            );

            String studyUid       = tags.getOrDefault(DicomTagReader.TAG_STUDY_INSTANCE_UID, folderName);
            String accessionNumber = tags.get(DicomTagReader.TAG_ACCESSION_NUMBER);
            String mrn            = tags.get(DicomTagReader.TAG_PATIENT_ID);
            String patName        = tags.get(DicomTagReader.TAG_PATIENT_NAME);
            String modality       = tags.get(DicomTagReader.TAG_MODALITY);

            // Skip studies already linked or saved as conflict — avoids repeated processing
            if (processedStudies.contains(studyUid)) continue;

            log.info("New study arrived: uid={} accession={} mrn={} modality={} files={}",
                studyUid, accessionNumber, mrn, modality, dcmFiles.length);
            doLink(studyUid, studyDir.getAbsolutePath(), accessionNumber, mrn, patName, modality, dcmFiles.length);
            processedStudies.add(studyUid);
        }
    }

    private void doLink(String studyUid, String studyPath, String accessionNumber,
                        String mrn, String patName, String modality, int fileCount) {
        RadiologyOrder order;

        // 1. Exact match by StudyInstanceUID (already pre-linked or re-arrived)
        Optional<RadiologyOrder> exact = radRepo.findByStudyInstanceUid(studyUid);
        if (exact.isPresent()) {
            order = exact.get();
        } else {
            List<RadiologyOrder> candidates = List.of();

            // 2. AccessionNumber → orderNumber (strongest: scanner got it from DICOM Worklist)
            if (accessionNumber != null && !accessionNumber.isBlank()) {
                candidates = radRepo.findByOrderNumber(accessionNumber)
                    .map(List::of).orElse(List.of());
                if (!candidates.isEmpty())
                    log.info("Matched study {} by AccessionNumber={}", studyUid, accessionNumber);
            }

            // 3. MRN + modality (good when no worklist; may return multiple orders)
            //    Normalise modality: DICOM sends "CT" but order may say "CT Scan" — match if
            //    either string starts with the other (case-insensitive).
            if (candidates.isEmpty() && mrn != null && modality != null) {
                List<RadiologyOrder> byMrn = radRepo.findAllByOrderByIdDesc().stream()
                    .filter(o -> o.getStudyInstanceUid() == null)
                    .filter(o -> o.getPatient() != null && mrn.equalsIgnoreCase(o.getPatient().getMrn()))
                    .filter(o -> o.getModality() != null && modalityMatches(modality, o.getModality()))
                    .filter(o -> o.getStatus() != RadiologyOrder.Status.DELIVERED)
                    .collect(java.util.stream.Collectors.toList());
                if (!byMrn.isEmpty()) {
                    candidates = List.of(byMrn.get(byMrn.size() - 1)); // oldest first (FIFO)
                    log.info("Matched study {} by MRN={} modality={}", studyUid, mrn, modality);
                }
            }

            // 4. Patient name similarity (last resort)
            if (candidates.isEmpty() && patName != null) {
                String clean = patName.replace("^", " ").strip().toLowerCase();
                candidates = radRepo.findAllByOrderByIdDesc().stream()
                    .filter(o -> o.getStudyInstanceUid() == null)
                    .filter(o -> modality == null || o.getModality() == null
                              || modalityMatches(modality, o.getModality()))
                    .filter(o -> {
                        if (o.getPatient() == null) return false;
                        String ln = o.getPatient().getLastName();
                        return ln != null && clean.contains(ln.toLowerCase());
                    })
                    .limit(1).toList();
                if (!candidates.isEmpty())
                    log.info("Matched study {} by patient name similarity ({})", studyUid, patName);
            }

            if (candidates.isEmpty()) {
                log.warn("No matching order — saving conflict: studyUID={} accession={} mrn={}",
                    studyUid, accessionNumber, mrn);
                saveConflict(studyUid, studyPath, accessionNumber, mrn, patName, modality,
                    fileCount, "NO_MATCH",
                    "No open RadiologyOrder found for AccessionNumber=" + accessionNumber
                    + " MRN=" + mrn + " Modality=" + modality);
                return;
            }
            order = candidates.get(0);
        }

        // ── Patient identity cross-check ──────────────────────────────────────
        if (order.getPatient() != null) {
            String expectedMrn   = order.getPatient().getMrn();
            String expectedFirst = order.getPatient().getFirstName();
            String expectedLast  = order.getPatient().getLastName();
            String detail        = null;

            if (mrn != null && !mrn.isBlank() && !mrn.equalsIgnoreCase(expectedMrn)) {
                // MRN provided but wrong
                detail = String.format(
                    "AccessionNumber=%s matched order #%s (patient %s %s / MRN %s) " +
                    "but DICOM PatientID=%s PatientName=%s",
                    accessionNumber, order.getOrderNumber(),
                    expectedFirst, expectedLast, expectedMrn, mrn, patName);
            } else if (patName != null) {
                // MRN matches (or absent) — name must also match
                String dicomClean    = patName.replace("^", " ").strip().toLowerCase();
                String expectedClean = (expectedFirst + " " + expectedLast).strip().toLowerCase();
                boolean nameOk = dicomClean.contains(expectedLast.toLowerCase())
                              || expectedClean.contains(dicomClean);
                if (!nameOk) {
                    detail = String.format(
                        "AccessionNumber=%s matched order #%s (patient %s %s / MRN %s) " +
                        "but DICOM PatientName=%s does not match",
                        accessionNumber, order.getOrderNumber(),
                        expectedFirst, expectedLast, expectedMrn, patName);
                }
            }

            if (detail != null) {
                log.error("PATIENT MISMATCH — saving conflict: {}", detail);
                saveConflict(studyUid, studyPath, accessionNumber, mrn, patName, modality,
                    fileCount, "PATIENT_MISMATCH", detail);
                return;
            }
        }

        order.setStudyInstanceUid(studyUid);
        order.setStudyPath(studyPath);
        order.setImageCount(fileCount);
        order.setImagesArrivedAt(LocalDateTime.now());

        if (order.getStatus() == RadiologyOrder.Status.ORDERED
                || order.getStatus() == RadiologyOrder.Status.SCHEDULED) {
            order.setStatus(RadiologyOrder.Status.IN_PROGRESS);
        }

        radRepo.save(order);
        log.info("Study {} linked to order #{} ({})", studyUid, order.getId(),
            order.getPatient() != null ? order.getPatient().getMrn() : "?");
    }

    // ── Conflict helpers ──────────────────────────────────────────────────────

    private void saveConflict(String studyUid, String studyPath, String accessionNumber,
                              String dicomPatientId, String dicomPatientName, String modality,
                              int fileCount, String reason, String detail) {
        // If a conflict row already exists for this study + patient identity, keep it as-is.
        // Never update arrivedAt — the first-seen timestamp must be preserved.
        boolean alreadyExists = conflictRepo.findAllByStudyInstanceUid(studyUid).stream()
            .filter(c -> java.util.Objects.equals(c.getDicomPatientId(), dicomPatientId))
            .filter(c -> java.util.Objects.equals(c.getDicomPatientName(), dicomPatientName))
            .filter(c -> "PENDING".equals(c.getStatus()))
            .findFirst().isPresent();
        if (alreadyExists) {
            log.debug("Conflict already recorded for studyUID={} patientId={} — skipping", studyUid, dicomPatientId);
            return;
        }
        DicomConflict c = new DicomConflict();
        c.setStudyInstanceUid(studyUid);
        c.setStudyPath(studyPath);
        c.setAccessionNumber(accessionNumber);
        c.setDicomPatientId(dicomPatientId);
        c.setDicomPatientName(dicomPatientName);
        c.setModality(modality);
        c.setImageCount(fileCount);
        c.setConflictReason(reason);
        c.setConflictDetail(detail);
        c.setArrivedAt(LocalDateTime.now());
        c.setStatus("PENDING");
        conflictRepo.save(c);
        log.info("Conflict saved: studyUID={} reason={}", studyUid, reason);
    }

    // ── Status ────────────────────────────────────────────────────────────────

    public boolean isRunning()        { return scpProcess != null && scpProcess.isAlive(); }
    public int    getPort()           { return scpPort; }
    public String getAeTitle()        { return aeTitle; }
    public String getStoreDir()       { return storeDir; }
    public long   getPendingConflicts() { return conflictRepo.countByStatus("PENDING"); }

    // ── Helpers ───────────────────────────────────────────────────────────────

    /**
     * Returns true when the DICOM modality code (e.g. "CT") matches an order modality
     * that may be a longer label (e.g. "CT Scan", "MRI Brain").
     * Rule: either string starts with the other, case-insensitively.
     */
    private boolean modalityMatches(String dicomModality, String orderModality) {
        if (dicomModality == null || orderModality == null) return false;
        String d = dicomModality.trim().toUpperCase();
        String o = orderModality.trim().toUpperCase();
        return o.startsWith(d) || d.startsWith(o);
    }

    private String findExecutable(String name) {
        // Direct path (absolute or relative with extension)
        File direct = new File(name);
        if (direct.exists()) return direct.getAbsolutePath();
        // Windows: try with .exe suffix
        File directExe = new File(name.endsWith(".exe") ? name : name + ".exe");
        if (directExe.exists()) return directExe.getAbsolutePath();
        // Search PATH
        String path = System.getenv("PATH");
        if (path != null) {
            for (String dir : path.split(File.pathSeparator)) {
                File f = new File(dir, name);
                if (f.exists()) return f.getAbsolutePath();
                File fExe = new File(dir, name + ".exe");
                if (fExe.exists()) return fExe.getAbsolutePath();
            }
        }
        // Unix fallback paths
        for (String candidate : List.of(
                "/usr/local/bin/" + name,
                "/opt/homebrew/bin/" + name,
                "/usr/bin/" + name)) {
            if (new File(candidate).exists()) return candidate;
        }
        return null;
    }
}
