package com.joe.his.controller;

import com.joe.his.entity.radiology.RadiologyOrder;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.RadiologyOrderRepository;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.io.File;
import java.io.IOException;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Stream;

/**
 * Handles:
 *   POST /api/radiology/dicom-arrived  — webhook from DICOM-UI when study lands
 *   GET  /api/radiology/wado           — WADO-URI: serves raw DICOM files to OHIF
 *   GET  /api/radiology/studies/{uid}/instances — lists DICOM files in a study (for OHIF)
 */
@RestController
@RequestMapping("/api/radiology")
@RequiredArgsConstructor
public class DicomController {

    private static final Logger log = LoggerFactory.getLogger(DicomController.class);

    private final RadiologyOrderRepository radRepo;
    private final PatientRepository patientRepo;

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

        // 1. Copy study folder into our dicom-store (if path is provided and different)
        String destPath = studyPath; // default: use where DICOM-UI stored it
        if (studyPath != null && !studyPath.isBlank()) {
            try {
                Path src  = Paths.get(studyPath);
                Path dest = Paths.get(dicomStoreDir, studyInstanceUid);
                if (!dest.toFile().exists()) {
                    copyFolder(src, dest);
                    destPath = dest.toString();
                    log.info("Copied DICOM study to {}", dest);
                }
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
            // Match by PatientID (MRN) + modality
            List<RadiologyOrder> candidates = patientId != null
                    ? radRepo.findActiveByMrnAndModality(patientId, modality)
                    : List.of();

            if (candidates.isEmpty() && patientName != null) {
                // Fallback: search all active orders, match by name similarity
                candidates = radRepo.findAllByOrderByIdDesc().stream()
                        .filter(o -> o.getStudyInstanceUid() == null)
                        .filter(o -> o.getModality() != null && o.getModality().equalsIgnoreCase(modality))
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
                // No matching order — create an unlinked record so images aren't lost
                log.warn("No matching RadiologyOrder for studyUID={}, patientId={} — study stored but unlinked", studyInstanceUid, patientId);
                return ResponseEntity.ok(Map.of(
                        "matched", false,
                        "studyInstanceUid", studyInstanceUid,
                        "message", "Study stored but no matching order found"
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

    @GetMapping("/studies/{uid}/instances")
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
            walk.filter(p -> p.toString().endsWith(".dcm"))
                .sorted()
                .forEach(p -> {
                    String fname = p.getFileName().toString();
                    String sopUid = fname.replace(".dcm", "");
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
    // Helpers
    // ─────────────────────────────────────────────────────────────────────────

    private File findDicomFile(File dir, String objectUID) {
        if (objectUID != null && !objectUID.isBlank()) {
            try (Stream<Path> walk = Files.walk(dir.toPath())) {
                return walk.filter(p -> p.getFileName().toString().equals(objectUID + ".dcm")
                                     || p.getFileName().toString().equals(objectUID))
                           .findFirst().map(Path::toFile).orElse(null);
            } catch (IOException e) { return null; }
        }
        // No objectUID — return first .dcm found
        try (Stream<Path> walk = Files.walk(dir.toPath())) {
            return walk.filter(p -> p.toString().endsWith(".dcm"))
                       .findFirst().map(Path::toFile).orElse(null);
        } catch (IOException e) { return null; }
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
}
