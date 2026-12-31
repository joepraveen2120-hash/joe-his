package com.joe.his.controller;

import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Ward;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.BedRepository;
import com.joe.his.repository.WardRepository;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/beds")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class BedController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT')";
    private static final String ONLY_BY_ADMISSION = "A bed is only occupied by admitting a patient to it";
    private static final Pattern NUMBER = Pattern.compile("(.*?)(\\d+)");

    private final BedRepository bedRepo;
    private final WardRepository wardRepo;
    private final AdmissionRepository admissionRepo;

    @GetMapping
    public List<Bed> getAll() { return bedRepo.findAll(); }

    @GetMapping("/available")
    public List<Bed> getAvailable() { return bedRepo.findByStatusOrderById("AVAILABLE"); }

    @GetMapping("/ward/{wardId}")
    public List<Bed> getByWard(@PathVariable Long wardId) { return bedRepo.findByWardIdOrderById(wardId); }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<Bed> create(@RequestBody Bed bed) {
        if (bed.getWard() == null || bed.getWard().getId() == null) throw ApiException.badRequest("Ward is required");
        if (bedRepo.existsByWardIdAndBedNumberIgnoreCase(bed.getWard().getId(), bed.getBedNumber())) throw ApiException.badRequest("Bed " + bed.getBedNumber() + " already exists in this ward");
        if (bed.getStatus() == null) bed.setStatus("AVAILABLE");
        if ("OCCUPIED".equals(bed.getStatus())) throw ApiException.badRequest(ONLY_BY_ADMISSION);
        return ResponseEntity.ok(bedRepo.save(bed));
    }

    /** The state of a bed with a patient follows the admission: it cannot be changed here, also not by a form that was opened before the patient came. */
    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<Bed> update(@PathVariable Long id, @RequestBody Bed updated) {
        return bedRepo.findById(id).map(b -> {
            boolean patient = admissionRepo.findInHouse().stream().anyMatch(a -> a.getBed() != null && id.equals(a.getBed().getId()));
            String wanted = updated.getStatus() != null ? updated.getStatus() : patient ? "OCCUPIED" : b.getStatus();
            Long ward = updated.getWard() == null ? null : updated.getWard().getId();
            if (ward == null) updated.setWard(b.getWard());
            boolean moved = ward != null && b.getWard() != null && !ward.equals(b.getWard().getId());
            if (patient && (moved || !"OCCUPIED".equals(wanted)))
                throw ApiException.conflict("A patient lies in bed " + b.getBedNumber() + ". It becomes free when the patient is moved or discharged.");
            if (!patient && "OCCUPIED".equals(wanted) && !"OCCUPIED".equals(b.getStatus())) throw ApiException.badRequest(ONLY_BY_ADMISSION);
            if (moved && bedRepo.existsByWardIdAndBedNumberIgnoreCase(ward, b.getBedNumber())) throw ApiException.badRequest("Bed " + b.getBedNumber() + " already exists in this ward");
            updated.setId(id);
            updated.setBedNumber(b.getBedNumber());
            updated.setStatus(wanted);
            return ResponseEntity.ok(bedRepo.save(updated));
        }).orElse(ResponseEntity.notFound().build());
    }

    /** Makes the beds that are missing up to the capacity of the ward. body: bedType and chargePerDay of the new beds. */
    @PostMapping("/generate/{wardId}")
    @PreAuthorize(CREATE)
    public ResponseEntity<?> generate(@PathVariable Long wardId, @RequestBody(required = false) Map<String, Object> body) {
        Ward ward = wardRepo.findById(wardId).orElse(null);
        if (ward == null) return ResponseEntity.notFound().build();
        int capacity = ward.getCapacity() != null ? ward.getCapacity() : 0;
        if (capacity <= 0) throw ApiException.badRequest("Ward capacity is 0 — set capacity before generating beds");

        List<Bed> there = bedRepo.findByWardIdOrderById(wardId);
        int missing = capacity - there.size();
        if (missing <= 0) return ResponseEntity.ok(Map.of(
                "generated", 0,
                "skipped", there.size(),
                "total", there.size(),
                "message", "Ward already has " + there.size() + " beds (capacity " + capacity + ") — nothing to generate"
        ));

        Object type = body == null ? null : body.get("bedType"), charge = body == null ? null : body.get("chargePerDay");
        List<Bed> created = new ArrayList<>();
        for (String number : nextNumbers(ward, there, missing)) {
            Bed b = new Bed();
            b.setWard(ward);
            b.setBedNumber(number);
            b.setBedType(type == null ? "GENERAL" : type.toString());
            b.setChargePerDay(charge == null ? null : new BigDecimal(charge.toString()));
            b.setStatus("AVAILABLE");
            created.add(bedRepo.save(b));
        }
        return ResponseEntity.ok(Map.of(
                "generated", created.size(),
                "skipped", there.size(),
                "total", capacity,
                "first", created.get(0).getBedNumber(),
                "last", created.get(created.size() - 1).getBedNumber()
        ));
    }

    /** Goes on where the ward stopped: after GWM-08 comes GWM-09. A new ward starts with the first letters of its code, or with the whole code when another ward uses these letters. */
    private List<String> nextNumbers(Ward ward, List<Bed> there, int count) {
        String code = ward.getWardCode(), start = code.substring(0, Math.min(3, code.length())) + "-";
        if (bedRepo.existsByBedNumberStartingWithAndWardIdNot(start, ward.getId())) start = code.substring(0, Math.min(16, code.length())) + "-";
        int width = 3;
        long last = 0;
        Map<String, List<Matcher>> kinds = there.stream().map(b -> NUMBER.matcher(b.getBedNumber())).filter(Matcher::matches).filter(m -> m.group(2).length() < 10).collect(Collectors.groupingBy(m -> m.group(1)));
        List<Matcher> usual = kinds.values().stream().max((a, b) -> Integer.compare(a.size(), b.size())).orElse(null);
        if (usual != null) {
            start = usual.get(0).group(1);
            width = usual.stream().mapToInt(m -> m.group(2).length()).max().orElse(width);
            last = usual.stream().mapToLong(m -> Long.parseLong(m.group(2))).max().orElse(0);
        }
        List<String> numbers = new ArrayList<>();
        for (int i = 1; i <= count; i++) numbers.add(start + String.format("%0" + width + "d", last + i));
        return numbers;
    }
}
