package com.joe.his.controller;

import com.joe.his.entity.ipd.IpdEncounter;
import com.joe.his.repository.ipd.IpdEncounterRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/ipd-encounters")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('ADT_VIEW', 'IPD_VIEW', 'NURSING_VIEW')")
public class IpdEncounterController {

    private final IpdEncounterRepository encounterRepo;

    @GetMapping
    public List<IpdEncounter> getActive() {
        return encounterRepo.findByStatusOrderById(IpdEncounter.Status.ACTIVE);
    }

    @GetMapping("/{id}")
    public ResponseEntity<IpdEncounter> getById(@PathVariable Long id) {
        return encounterRepo.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/number/{encounterNumber}")
    public ResponseEntity<IpdEncounter> getByNumber(@PathVariable String encounterNumber) {
        return encounterRepo.findByEncounterNumber(encounterNumber)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/by-admission/{admissionId}")
    public ResponseEntity<IpdEncounter> getByAdmission(@PathVariable Long admissionId) {
        return encounterRepo.findByAdmissionId(admissionId)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/patient/{patientId}")
    public List<IpdEncounter> getByPatient(@PathVariable Long patientId) {
        return encounterRepo.findByPatientIdOrderByAdmittedAtDescIdDesc(patientId);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("@perm.has('ADT_EDIT', 'IPD_EDIT')")
    public ResponseEntity<?> updateStatus(@PathVariable Long id,
                                           @RequestBody Map<String, String> body) {
        return encounterRepo.findById(id).map(enc -> {
            try {
                enc.setStatus(IpdEncounter.Status.valueOf(body.get("status")));
                return ResponseEntity.ok(encounterRepo.save(enc));
            } catch (IllegalArgumentException e) {
                return ResponseEntity.badRequest().body(Map.of("message", "Invalid status: " + body.get("status")));
            }
        }).orElse(ResponseEntity.notFound().build());
    }
}
