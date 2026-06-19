package com.joe.his.controller;

import com.joe.his.entity.master.Bed;
import com.joe.his.repository.BedRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/beds")
@RequiredArgsConstructor
public class BedController {

    private final BedRepository bedRepo;

    @GetMapping
    public List<Bed> getAll() { return bedRepo.findAll(); }

    @GetMapping("/available")
    public List<Bed> getAvailable() { return bedRepo.findByStatus("AVAILABLE"); }

    @GetMapping("/ward/{wardId}")
    public List<Bed> getByWard(@PathVariable Long wardId) { return bedRepo.findByWardId(wardId); }

    @PostMapping
    public ResponseEntity<Bed> create(@RequestBody Bed bed) {
        return ResponseEntity.ok(bedRepo.save(bed));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Bed> update(@PathVariable Long id, @RequestBody Bed updated) {
        return bedRepo.findById(id).map(b -> {
            updated.setId(id);
            return ResponseEntity.ok(bedRepo.save(updated));
        }).orElse(ResponseEntity.notFound().build());
    }
}
