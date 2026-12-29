package com.joe.his.controller;

import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Ward;
import com.joe.his.repository.BedRepository;
import com.joe.his.repository.WardRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/beds")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class BedController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT')";

    private final BedRepository bedRepo;
    private final WardRepository wardRepo;

    @GetMapping
    public List<Bed> getAll() { return bedRepo.findAll(); }

    @GetMapping("/available")
    public List<Bed> getAvailable() { return bedRepo.findByStatus("AVAILABLE"); }

    @GetMapping("/ward/{wardId}")
    public List<Bed> getByWard(@PathVariable Long wardId) { return bedRepo.findByWardId(wardId); }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<Bed> create(@RequestBody Bed bed) {
        return ResponseEntity.ok(bedRepo.save(bed));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<Bed> update(@PathVariable Long id, @RequestBody Bed updated) {
        return bedRepo.findById(id).map(b -> {
            updated.setId(id);
            return ResponseEntity.ok(bedRepo.save(updated));
        }).orElse(ResponseEntity.notFound().build());
    }

    // Bulk-generate beds up to ward capacity — only creates as many as are still missing
    @PostMapping("/generate/{wardId}")
    @PreAuthorize(CREATE)
    public ResponseEntity<?> generate(@PathVariable Long wardId) {
        Ward ward = wardRepo.findById(wardId).orElse(null);
        if (ward == null) return ResponseEntity.notFound().build();
        int capacity = ward.getCapacity() != null ? ward.getCapacity() : 0;
        if (capacity <= 0) return ResponseEntity.badRequest()
                .body(Map.of("message", "Ward capacity is 0 — set capacity before generating beds"));

        List<Bed> existingBeds = bedRepo.findByWardId(wardId);
        int alreadyExists = existingBeds.size();
        int toCreate = capacity - alreadyExists;

        if (toCreate <= 0) return ResponseEntity.ok(Map.of(
                "generated", 0,
                "skipped", alreadyExists,
                "total", alreadyExists,
                "message", "Ward already has " + alreadyExists + " beds (capacity " + capacity + ") — nothing to generate"
        ));

        Set<String> existingNumbers = existingBeds.stream()
                .map(Bed::getBedNumber).collect(Collectors.toSet());

        String prefix = ward.getWardCode().length() > 3
                ? ward.getWardCode().substring(0, 3) : ward.getWardCode();

        List<Bed> created = new ArrayList<>();
        int seq = 1;
        while (created.size() < toCreate) {
            String num = String.format("%s-%03d", prefix, seq++);
            if (existingNumbers.contains(num)) continue;
            Bed b = new Bed();
            b.setWard(ward);
            b.setBedNumber(num);
            b.setBedType("GENERAL");
            b.setStatus("AVAILABLE");
            created.add(bedRepo.save(b));
        }
        return ResponseEntity.ok(Map.of(
                "generated", created.size(),
                "skipped", alreadyExists,
                "total", capacity
        ));
    }
}
