package com.joe.his.service;

import com.joe.his.repository.DicomConflictRepository;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.*;

/**
 * Starts a DCMTK storescp process to receive DICOM C-STORE requests.
 * Polls the store directory every 15 s and hands arrived studies to
 * {@link DicomStudyLinker}, which links them to their RadiologyOrder.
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

    private final DicomStudyLinker studyLinker;
    private final DicomConflictRepository conflictRepo;

    private Process scpProcess;
    private final ScheduledExecutorService scheduler = Executors.newScheduledThreadPool(2);
    // Studies already processed (linked or saved as conflict) — skip on future polls
    private final Set<String> processedStudies = ConcurrentHashMap.newKeySet();

    public DicomStorescpService(DicomStudyLinker studyLinker,
                                DicomConflictRepository conflictRepo) {
        this.studyLinker  = studyLinker;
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
            try {
                studyLinker.arrived(new DicomStudyLinker.Study(
                    studyUid, studyDir.getAbsolutePath(), accessionNumber, mrn, patName, modality, dcmFiles.length));
                processedStudies.add(studyUid);
            } catch (Exception e) {
                // Tried again at the next poll; an exception that gets out of here would end the polling for good
                log.error("Could not process study {}", studyUid, e);
            }
        }
    }

    // ── Status ────────────────────────────────────────────────────────────────

    public boolean isRunning()        { return scpProcess != null && scpProcess.isAlive(); }
    public int    getPort()           { return scpPort; }
    public String getAeTitle()        { return aeTitle; }
    public String getStoreDir()       { return storeDir; }
    public long   getPendingConflicts() { return conflictRepo.countByStatus("PENDING"); }

    // ── Helpers ───────────────────────────────────────────────────────────────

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
