package com.joe.his.controller;

import com.joe.his.entity.patient.Patient;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.PayerRepository;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;

@RestController
@RequestMapping("/api/patients")
@RequiredArgsConstructor
public class PatientController {

    private final PatientRepository patientRepo;
    private final PayerRepository   payerRepo;

    @GetMapping
    public List<Patient> getAll() { return patientRepo.findAll(); }

    @GetMapping("/search")
    public List<Patient> search(@RequestParam String q) { return patientRepo.search(q); }

    @GetMapping("/{id}")
    public ResponseEntity<Patient> getById(@PathVariable Long id) {
        return patientRepo.findById(id).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    // MRN instant lookup — used by Appointments, Check-in, OPD etc.
    @GetMapping("/mrn/{mrn}")
    public ResponseEntity<Patient> getByMrn(@PathVariable String mrn) {
        return patientRepo.findByMrn(mrn).map(ResponseEntity::ok).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<Patient> create(@Valid @RequestBody Patient patient) {
        patient.setMrn(generateMrn());
        resolvePayer(patient);
        return ResponseEntity.ok(patientRepo.save(patient));
    }

    @PutMapping("/{id}")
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

    private String generateMrn() {
        String date  = LocalDate.now().format(DateTimeFormatter.ofPattern("yyyyMMdd"));
        long   count = patientRepo.count() + 1;
        return "MRN" + date + String.format("%04d", count);
    }
}
