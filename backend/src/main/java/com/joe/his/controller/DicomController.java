package com.joe.his.controller;

import com.joe.his.entity.radiology.DicomConflict;
import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.DicomConflictRepository;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.RadiologyOrderRepository;
import com.joe.his.service.DicomStorescpService;
import com.joe.his.service.DicomTagReader;
import com.joe.his.service.DicomTranscoder;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.*;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.io.File;
import java.io.IOException;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;

/**
 * Handles:
 *   POST /api/radiology/dicom-arrived  — webhook from DICOM-UI / PACS
 *   GET  /api/radiology/wado           — WADO-URI: serves raw DICOM files
 *   GET  /api/radiology/studies/{uid}/instances — instance list for DWV viewer
 *   GET  /api/radiology/scp-status     — C-STORE SCP receiver status
 */
@RestController
@RequestMapping("/api/radiology")
@RequiredArgsConstructor
public class DicomController {

    private static final Logger log = LoggerFactory.getLogger(DicomController.class);

    private static volatile File cachedPythonScript;

    private static final String DCM_PIXELS_PY = """
import sys, json, base64
try:
    import pydicom
    import numpy as np
    ds = pydicom.dcmread(sys.argv[1])
    frame_idx = int(sys.argv[2]) if len(sys.argv) > 2 else 0
    arr = ds.pixel_array
    frames = 1
    if arr.ndim == 3:
        frames = arr.shape[0]
        arr = arr[frame_idx]
    slope = float(getattr(ds, 'RescaleSlope', 1.0))
    intercept = float(getattr(ds, 'RescaleIntercept', 0.0))
    def to_f(v):
        if v is None: return None
        try: return float(list(v)[0]) if hasattr(v, '__iter__') else float(v)
        except: return None
    wc = to_f(getattr(ds, 'WindowCenter', None))
    ww = to_f(getattr(ds, 'WindowWidth', None))
    flat = arr.astype('<i2').tobytes()
    b64 = base64.b64encode(flat).decode()
    print(json.dumps({'rows':int(arr.shape[0]),'cols':int(arr.shape[1]),
        'frames':frames,'rescaleSlope':slope,'rescaleIntercept':intercept,
        'windowCenter':wc,'windowWidth':ww,'pixels':b64}))
except Exception as e:
    import traceback
    print(json.dumps({'error':str(e),'trace':traceback.format_exc()}))
""";

    private File getPythonScript() throws IOException {
        if (cachedPythonScript == null || !cachedPythonScript.exists()) {
            synchronized (DicomController.class) {
                if (cachedPythonScript == null || !cachedPythonScript.exists()) {
                    cachedPythonScript = File.createTempFile("dcm_pixels_", ".py");
                    cachedPythonScript.deleteOnExit();
                    Files.writeString(cachedPythonScript.toPath(), DCM_PIXELS_PY);
                }
            }
        }
        return cachedPythonScript;
    }

    private final RadiologyOrderRepository radRepo;
    private final PatientRepository patientRepo;
    private final DicomConflictRepository conflictRepo;
    private final DicomStorescpService scpService;

    @Value("${dicom.store.dir:D:/dicom-store}")
    private String dicomStoreDir;

    @Value("${dicom.webhook.secret:joe-his-pacs-secret}")
    private String webhookSecret;

    // ─────────────────────────────────────────────────────────────────────────
    // WEBHOOK — called by DICOM-UI when a study arrives via C-STORE
    // ─────────────────────────────────────────────────────────────────────────

    @PostMapping("/dicom-arrived")
    public ResponseEntity<?> dicomArrived(
            @RequestHeader(value = "X-Webhook-Secret", required = false) String secret,
            @RequestBody Map<String, Object> body) {

        if (!webhookSecret.equals(secret)) {
            log.warn("DICOM webhook rejected — bad secret");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Bad secret");
        }

        String studyInstanceUid = str(body, "studyInstanceUid");
        String patientId        = str(body, "patientId");   // MRN from DICOM tag PatientID
        String patientName      = str(body, "patientName");
        String modality         = str(body, "modality");
        String studyPath        = str(body, "studyPath");    // local folder where DCM files sit
        int    imageCount       = body.get("imageCount") != null
                                  ? Integer.parseInt(body.get("imageCount").toString()) : 0;

        log.info("DICOM arrived: uid={} patientId={} modality={} files={}", studyInstanceUid, patientId, modality, imageCount);

        // 1. Copy study folder into our dicom-store (always overwrite — resend may have more files)
        String destPath = studyPath; // default: use where DICOM-UI stored it
        if (studyPath != null && !studyPath.isBlank()) {
            try {
                Path src  = Paths.get(studyPath);
                Path dest = Paths.get(dicomStoreDir, studyInstanceUid);
                copyFolder(src, dest);
                destPath = dest.toString();
                log.info("Copied DICOM study to {}", dest);
            } catch (Exception e) {
                log.warn("Could not copy DICOM files (will use original path): {}", e.getMessage());
            }
        }

        // 2. Find matching RadiologyOrder — try by MRN + modality first, then by studyUID
        Optional<RadiologyOrder> existing = radRepo.findByStudyInstanceUid(studyInstanceUid);
        RadiologyOrder order;

        if (existing.isPresent()) {
            order = existing.get();
        } else {
            // Normalize DICOM modality code (e.g. "CT") to the order modality label (e.g. "CT Scan")
            String normalizedModality = normalizeModality(modality);

            // Match by PatientID (MRN) + modality
            List<RadiologyOrder> candidates = patientId != null
                    ? radRepo.findActiveByMrnAndModality(patientId, normalizedModality)
                    : List.of();

            if (candidates.isEmpty() && patientName != null) {
                // Fallback: search all active orders, match by name similarity
                candidates = radRepo.findAllByOrderByIdDesc().stream()
                        .filter(o -> o.getStudyInstanceUid() == null)
                        .filter(o -> o.getModality() != null && o.getModality().equalsIgnoreCase(normalizedModality))
                        .filter(o -> {
                            if (o.getPatient() == null) return false;
                            String fullName = (o.getPatient().getFirstName() + " " + o.getPatient().getLastName()).toLowerCase();
                            return patientName.toLowerCase().contains(o.getPatient().getLastName().toLowerCase())
                                    || fullName.contains(patientName.toLowerCase().replace("^", " ").strip());
                        })
                        .limit(1)
                        .toList();
            }

            order = candidates.isEmpty() ? null : candidates.get(0);

            if (order == null) {
                log.warn("No matching RadiologyOrder for studyUID={}, patientId={} — saving as conflict", studyInstanceUid, patientId);
                // Save as a conflict so it appears in the Conflicts tab for manual linking
                boolean alreadyLogged = conflictRepo.findAllByStudyInstanceUid(studyInstanceUid)
                        .stream().anyMatch(c -> "PENDING".equals(c.getStatus()));
                if (!alreadyLogged) {
                    DicomConflict conflict = new DicomConflict();
                    conflict.setStudyInstanceUid(studyInstanceUid);
                    conflict.setStudyPath(destPath);
                    conflict.setDicomPatientId(patientId);
                    conflict.setDicomPatientName(patientName);
                    conflict.setModality(modality);
                    conflict.setImageCount(imageCount);
                    conflict.setConflictReason("NO_MATCH");
                    conflict.setConflictDetail("No RadiologyOrder found for PatientID=" + patientId + " modality=" + modality);
                    conflict.setArrivedAt(LocalDateTime.now());
                    conflict.setStatus("PENDING");
                    conflictRepo.save(conflict);
                }
                return ResponseEntity.ok(Map.of(
                        "matched", false,
                        "studyInstanceUid", studyInstanceUid,
                        "message", "Study stored but no matching order found — added to Conflicts"
                ));
            }
        }

        // 3. Update the order
        order.setStudyInstanceUid(studyInstanceUid);
        order.setStudyPath(destPath);
        order.setImageCount(imageCount);
        order.setImagesArrivedAt(LocalDateTime.now());

        // Auto-advance status: ORDERED→IN_PROGRESS, SCHEDULED→IN_PROGRESS
        if (order.getStatus() == RadiologyOrder.Status.ORDERED
                || order.getStatus() == RadiologyOrder.Status.SCHEDULED) {
            order.setStatus(RadiologyOrder.Status.IN_PROGRESS);
        }

        radRepo.save(order);
        log.info("Linked study {} to RadiologyOrder #{}", studyInstanceUid, order.getId());

        return ResponseEntity.ok(Map.of(
                "matched", true,
                "orderId", order.getId(),
                "orderNumber", order.getOrderNumber(),
                "studyInstanceUid", studyInstanceUid
        ));
    }

    // ─────────────────────────────────────────────────────────────────────────
    // WADO-URI — serves raw DICOM files. Used by OHIF Viewer.
    // GET /api/radiology/wado?requestType=WADO&studyUID=x&seriesUID=y&objectUID=z
    // ─────────────────────────────────────────────────────────────────────────

    @GetMapping("/wado")
    public ResponseEntity<?> wado(
            @RequestParam(required = false) String studyUID,
            @RequestParam(required = false) String seriesUID,
            @RequestParam(required = false) String objectUID,
            @RequestParam(required = false, defaultValue = "application/dicom") String contentType) {

        if (studyUID == null) return ResponseEntity.badRequest().body("studyUID required");

        // Find the DICOM file
        Optional<RadiologyOrder> orderOpt = radRepo.findByStudyInstanceUid(studyUID);
        if (orderOpt.isEmpty()) return ResponseEntity.notFound().build();

        RadiologyOrder order = orderOpt.get();
        String studyPath = order.getStudyPath();
        if (studyPath == null) studyPath = Paths.get(dicomStoreDir, studyUID).toString();

        File studyDir = new File(studyPath);
        if (!studyDir.exists()) return ResponseEntity.notFound().build();

        // If objectUID specified, find exact file; otherwise serve first DCM file
        File dcmFile = findDicomFile(studyDir, objectUID);
        if (dcmFile == null) return ResponseEntity.notFound().build();

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.parseMediaType("application/dicom"));
        headers.set("Content-Disposition", "inline; filename=\"" + dcmFile.getName() + "\"");
        return ResponseEntity.ok().headers(headers).body(new FileSystemResource(dcmFile));
    }

    // ─────────────────────────────────────────────────────────────────────────
    // STUDY MANIFEST — lists all DICOM instances in a study (for OHIF config)
    // GET /api/radiology/studies/{uid}/instances
    // ─────────────────────────────────────────────────────────────────────────

    @GetMapping("/studies/{uid:.+}/instances")
    public ResponseEntity<?> listInstances(@PathVariable("uid") String studyUid) {
        Optional<RadiologyOrder> orderOpt = radRepo.findByStudyInstanceUid(studyUid);
        if (orderOpt.isEmpty()) return ResponseEntity.notFound().build();

        RadiologyOrder order = orderOpt.get();
        String studyPath = order.getStudyPath();
        if (studyPath == null) studyPath = Paths.get(dicomStoreDir, studyUid).toString();

        File studyDir = new File(studyPath);
        if (!studyDir.exists()) return ResponseEntity.ok(List.of());

        List<Map<String, String>> instances = new ArrayList<>();
        try (Stream<Path> walk = Files.walk(studyDir.toPath())) {
            walk.filter(p -> p.toFile().isFile() && isDicomFile(p.toFile()))
                .sorted()
                .forEach(p -> {
                    String fname = p.getFileName().toString();
                    String sopUid = fname.endsWith(".dcm") ? fname.replace(".dcm", "") : fname;
                    instances.add(Map.of(
                            "url", "/api/radiology/wado?requestType=WADO&studyUID=" + studyUid
                                    + "&objectUID=" + sopUid,
                            "sopInstanceUid", sopUid,
                            "filename", fname
                    ));
                });
        } catch (IOException e) {
            log.error("Error listing DICOM files", e);
        }

        String patientName = order.getPatient() != null
                ? order.getPatient().getFirstName() + " " + order.getPatient().getLastName()
                : "";

        return ResponseEntity.ok(Map.of(
                "studyInstanceUid", studyUid,
                "patientName", patientName,
                "modality", order.getModality() != null ? order.getModality() : "",
                "instances", instances
        ));
    }

    // ─────────────────────────────────────────────────────────────────────────
    // SCP STATUS
    // ─────────────────────────────────────────────────────────────────────────

    @GetMapping("/scp-status")
    public ResponseEntity<Map<String, Object>> scpStatus() {
        return ResponseEntity.ok(Map.of(
            "running",          scpService.isRunning(),
            "port",             scpService.getPort(),
            "aeTitle",          scpService.getAeTitle(),
            "storeDir",         scpService.getStoreDir(),
            "pendingConflicts", scpService.getPendingConflicts()
        ));
    }

    // ─────────────────────────────────────────────────────────────────────────
    // WADO-UNCOMPRESSED — serves DICOM transcoded to Little Endian Explicit
    // (uncompressed). Uses dcm4che3 to decode any transfer syntax including
    // JPEG2000, and rewrites pixel data as raw uncompressed bytes.
    // GET /api/radiology/wado-uncompressed?studyUID=x&objectUID=y
    // ─────────────────────────────────────────────────────────────────────────

    @GetMapping("/wado-uncompressed")
    public ResponseEntity<?> wadoUncompressed(
            @RequestParam String studyUID,
            @RequestParam(required = false) String objectUID) {

        Optional<RadiologyOrder> orderOpt = radRepo.findByStudyInstanceUid(studyUID);
        String studyPath = orderOpt.map(RadiologyOrder::getStudyPath)
                .orElse(Paths.get(dicomStoreDir, studyUID).toString());

        File dcmFile = findDicomFile(new File(studyPath), objectUID);
        if (dcmFile == null) return ResponseEntity.notFound().build();

        try {
            byte[] out = DicomTranscoder.toUncompressed(dcmFile);
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.parseMediaType("application/dicom"));
            headers.set("Content-Disposition", "inline; filename=\"" + dcmFile.getName() + "\"");
            return ResponseEntity.ok().headers(headers).body(out);
        } catch (Exception e) {
            log.error("wado-uncompressed failed for {}", studyUID, e);
            return ResponseEntity.status(500).body("Transcode error: " + e.getMessage());
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // DICOM PIXELS — Python-decoded pixel data for canvas rendering in viewer
    // GET /api/radiology/dicom-pixels?studyUID=x&objectUID=y&frame=0
    // ─────────────────────────────────────────────────────────────────────────

    @GetMapping("/dicom-pixels")
    public ResponseEntity<?> dicomPixels(
            @RequestParam String studyUID,
            @RequestParam(required = false) String objectUID,
            @RequestParam(defaultValue = "0") int frame) {

        // Resolve study path — check linked orders then conflicts
        String studyPath = null;
        Optional<RadiologyOrder> orderOpt = radRepo.findByStudyInstanceUid(studyUID);
        if (orderOpt.isPresent()) {
            studyPath = orderOpt.get().getStudyPath();
        } else {
            Optional<DicomConflict> cOpt = conflictRepo.findFirstByStudyInstanceUidOrderByArrivedAtDesc(studyUID);
            if (cOpt.isPresent()) studyPath = cOpt.get().getStudyPath();
        }
        if (studyPath == null) studyPath = Paths.get(dicomStoreDir, studyUID).toString();

        File dcmFile = findDicomFile(new File(studyPath), objectUID);
        if (dcmFile == null) return ResponseEntity.notFound().build();

        try {
            File script = getPythonScript();
            ProcessBuilder pb = new ProcessBuilder(
                "python3", script.getAbsolutePath(),
                dcmFile.getAbsolutePath(), String.valueOf(frame)
            );
            pb.redirectErrorStream(true);
            Process proc = pb.start();
            String out = new String(proc.getInputStream().readAllBytes());
            proc.waitFor(30, TimeUnit.SECONDS);

            if (out.isBlank()) return ResponseEntity.status(500).body("{\"error\":\"No output from decoder\"}");
            return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).body(out);
        } catch (Exception e) {
            log.error("dicom-pixels failed for {}", studyUID, e);
            return ResponseEntity.status(500).body("{\"error\":\"" + e.getMessage() + "\"}");
        }
    }

    // ─────────────────────────────────────────────────────────────────────────
    // CONFLICTS — studies that couldn't be auto-linked
    // ─────────────────────────────────────────────────────────────────────────

    // GET /api/radiology/conflicts?status=PENDING
    @GetMapping("/conflicts")
    public ResponseEntity<List<DicomConflict>> listConflicts(
            @RequestParam(defaultValue = "PENDING") String status) {
        return ResponseEntity.ok(conflictRepo.findByStatusOrderByArrivedAtDesc(status));
    }

    // PUT /api/radiology/conflicts/{id}/link?orderId=X&force=false
    @PutMapping("/conflicts/{id}/link")
    public ResponseEntity<Map<String, Object>> linkConflict(
            @PathVariable Long id,
            @RequestParam Long orderId,
            @RequestParam(defaultValue = "false") boolean force,
            Authentication auth) {

        DicomConflict conflict = conflictRepo.findById(id)
            .orElse(null);
        if (conflict == null)
            return ResponseEntity.notFound().build();

        RadiologyOrder order = radRepo.findById(orderId).orElse(null);
        if (order == null)
            return ResponseEntity.badRequest().body(Map.of("error", "Order not found"));

        // Cross-check patient identity unless radiologist forces the link
        if (!force && order.getPatient() != null) {
            String expectedMrn  = order.getPatient().getMrn();
            String dicomMrn     = conflict.getDicomPatientId();
            String dicomName    = conflict.getDicomPatientName();
            String expectedLast = order.getPatient().getLastName();

            boolean mrnOk  = dicomMrn == null || dicomMrn.isBlank()
                          || dicomMrn.equalsIgnoreCase(expectedMrn);
            boolean nameOk = true;
            if (!mrnOk && dicomName != null) {
                String clean = dicomName.replace("^", " ").strip().toLowerCase();
                nameOk = clean.contains(expectedLast.toLowerCase());
            }

            if (!mrnOk && !nameOk) {
                // Return 409 so the UI can show the mismatch and ask for confirmation
                return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "mismatch",       true,
                    "dicomPatientId", dicomMrn   != null ? dicomMrn  : "",
                    "dicomName",      dicomName  != null ? dicomName : "",
                    "orderPatient",   order.getPatient().getFirstName() + " "
                                      + order.getPatient().getLastName(),
                    "orderMrn",       expectedMrn,
                    "message",        "Patient details differ — confirm force-link?"
                ));
            }
        }

        // Perform the link
        order.setStudyInstanceUid(conflict.getStudyInstanceUid());
        order.setStudyPath(conflict.getStudyPath());
        order.setImageCount(conflict.getImageCount());
        order.setImagesArrivedAt(LocalDateTime.now());
        if (order.getStatus() == RadiologyOrder.Status.ORDERED
                || order.getStatus() == RadiologyOrder.Status.SCHEDULED) {
            order.setStatus(RadiologyOrder.Status.IN_PROGRESS);
        }
        if (force) {
            order.setVerificationNotes("Force-linked from conflict #" + id
                + " by " + (auth != null ? auth.getName() : "?")
                + ". DICOM PatientID=" + conflict.getDicomPatientId()
                + " Name=" + conflict.getDicomPatientName());
        }
        radRepo.save(order);

        // Mark conflict resolved
        conflict.setStatus("RESOLVED");
        conflict.setLinkedOrder(order);
        conflict.setResolvedBy(auth != null ? auth.getName() : "manual");
        conflict.setResolvedAt(LocalDateTime.now());
        conflictRepo.save(conflict);

        log.info("Conflict #{} resolved — study {} linked to order #{} by {} (force={})",
            id, conflict.getStudyInstanceUid(), orderId,
            auth != null ? auth.getName() : "?", force);

        return ResponseEntity.ok(Map.of(
            "linked", true,
            "orderId", orderId,
            "studyInstanceUid", conflict.getStudyInstanceUid()
        ));
    }

    // DELETE /api/radiology/conflicts/{id}  — dismiss (keep files, won't auto-retry)
    @DeleteMapping("/conflicts/{id}")
    public ResponseEntity<Void> dismissConflict(@PathVariable Long id, Authentication auth) {
        conflictRepo.findById(id).ifPresent(c -> {
            c.setStatus("DISMISSED");
            c.setResolvedBy(auth != null ? auth.getName() : "manual");
            c.setResolvedAt(LocalDateTime.now());
            conflictRepo.save(c);
            log.info("Conflict #{} dismissed by {}", id, auth != null ? auth.getName() : "?");
        });
        return ResponseEntity.noContent().build();
    }

    // ─────────────────────────────────────────────────────────────────────────
    // Helpers
    // ─────────────────────────────────────────────────────────────────────────

    private File findDicomFile(File dir, String objectUID) {
        if (objectUID != null && !objectUID.isBlank()) {
            try (Stream<Path> walk = Files.walk(dir.toPath())) {
                return walk.filter(p -> p.getFileName().toString().equals(objectUID + ".dcm")
                                     || p.getFileName().toString().equals(objectUID)
                                     || p.getFileName().toString().startsWith(objectUID + "."))
                           .findFirst().map(Path::toFile).orElse(null);
            } catch (IOException e) { return null; }
        }
        // No objectUID — return first DICOM file found (any extension)
        try (Stream<Path> walk = Files.walk(dir.toPath())) {
            return walk.filter(p -> p.toFile().isFile() && isDicomFile(p.toFile()))
                .findFirst().map(Path::toFile).orElse(null);
        } catch (IOException e) { return null; }
    }

    /** Returns true if the file starts with the DICOM magic bytes "DICM" at offset 128. */
    private boolean isDicomFile(File f) {
        if (f.length() < 132) return false;
        try (var raf = new java.io.RandomAccessFile(f, "r")) {
            raf.seek(128);
            byte[] magic = new byte[4];
            raf.readFully(magic);
            return magic[0] == 'D' && magic[1] == 'I' && magic[2] == 'C' && magic[3] == 'M';
        } catch (IOException e) { return false; }
    }

    private void copyFolder(Path src, Path dest) throws IOException {
        Files.createDirectories(dest);
        try (Stream<Path> walk = Files.walk(src)) {
            walk.forEach(s -> {
                try {
                    Path d = dest.resolve(src.relativize(s));
                    if (Files.isDirectory(s)) Files.createDirectories(d);
                    else Files.copy(s, d, StandardCopyOption.REPLACE_EXISTING);
                } catch (IOException e) {
                    log.warn("Copy failed for {}: {}", s, e.getMessage());
                }
            });
        }
    }

    private String str(Map<String, Object> body, String key) {
        return body.get(key) != null ? body.get(key).toString() : null;
    }

    /** Maps DICOM modality codes to the label used in RadiologyOrder.modality */
    private String normalizeModality(String dicomCode) {
        if (dicomCode == null) return null;
        return switch (dicomCode.toUpperCase()) {
            case "CT"             -> "CT Scan";
            case "MR", "MRI"     -> "MRI";
            case "CR", "DX", "DR"-> "X-Ray";
            case "US"             -> "Ultrasound";
            case "NM"             -> "Nuclear Medicine";
            case "PT"             -> "PET";
            case "XA"             -> "Angiography";
            case "MG"             -> "Mammography";
            case "ECG", "EKG"    -> "ECG";
            default               -> dicomCode; // pass through if no mapping
        };
    }
}
