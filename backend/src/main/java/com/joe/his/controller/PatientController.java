package com.joe.his.controller;

import com.joe.his.entity.patient.Patient;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.PayerRepository;
import com.joe.his.service.EmrService;
import com.joe.his.service.RecordNumbers;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/patients")
@RequiredArgsConstructor
@PreAuthorize("@perm.seesPatients()")
public class PatientController {

    private final PatientRepository patientRepo;
    private final PayerRepository   payerRepo;
    private final RecordNumbers numbers;
    private final EmrService emr;

    @GetMapping
    public List<Patient> getAll() { return patientRepo.findAll(); }

    @GetMapping("/search")
    public List<Patient> search(@RequestParam String q) { return patientRepo.search(q); }

    @GetMapping("/{id}")
    public ResponseEntity<Patient> getById(@PathVariable Long id) {
        return patientRepo.findById(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/{id}/allergies")
    @PreAuthorize("@perm.seesAllergies()")
    public ResponseEntity<?> allergies(@PathVariable Long id) { return ResponseEntity.ok(emr.allergies(id)); }

    // MRN instant lookup — used by Appointments, Check-in, OPD etc.
    @GetMapping("/mrn/{mrn}")
    public ResponseEntity<Patient> getByMrn(@PathVariable String mrn) {
        return patientRepo.findByMrn(mrn).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @PreAuthorize("@perm.has('PATIENTS_CREATE')")
    public ResponseEntity<Patient> create(@Valid @RequestBody Patient patient) {
        resolvePayer(patient);
        return ResponseEntity.ok(numbers.save(RecordNumbers.Kind.PATIENT, patient, Patient::setMrn, patientRepo));
    }

    @PutMapping("/{id}")
    @PreAuthorize("@perm.has('PATIENTS_EDIT')")
    public ResponseEntity<Patient> update(@PathVariable Long id, @Valid @RequestBody Patient updated) {
        return patientRepo.findById(id).map(p -> {
            updated.setId(p.getId());
            updated.setMrn(p.getMrn());
            resolvePayer(updated);
            return ResponseEntity.ok(patientRepo.save(updated));
        }).orElse(ResponseEntity.notFound().build());
    }

    private void resolvePayer(Patient p) {
        if (p.getInsurancePayer() != null && p.getInsurancePayer().getId() != null)
            payerRepo.findById(p.getInsurancePayer().getId()).ifPresent(p::setInsurancePayer);
        else
            p.setInsurancePayer(null);
    }
}
