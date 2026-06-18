package com.joe.his.controller;

import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.repository.MedicineRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/medicines")
@RequiredArgsConstructor
public class MedicineController {

    private final MedicineRepository medicineRepo;

    @GetMapping
    public List<Medicine> getAll() { return medicineRepo.findAll(); }

    @GetMapping("/active")
    public List<Medicine> getActive() { return medicineRepo.findByStatus("ACTIVE"); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Medicine medicine) {
        if (medicineRepo.existsByMedicineCode(medicine.getMedicineCode()))
            return ResponseEntity.badRequest().body("Medicine code already exists");
        return ResponseEntity.ok(medicineRepo.save(medicine));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Medicine updated) {
        return medicineRepo.findById(id).map(m -> {
            m.setMedicineName(updated.getMedicineName());
            m.setGenericName(updated.getGenericName());
            m.setStrength(updated.getStrength());
            m.setDosageForm(updated.getDosageForm());
            m.setManufacturer(updated.getManufacturer());
            m.setBatchNumber(updated.getBatchNumber());
            m.setExpiryDate(updated.getExpiryDate());
            m.setStock(updated.getStock());
            m.setUnitPrice(updated.getUnitPrice());
            m.setStatus(updated.getStatus());
            return ResponseEntity.ok(medicineRepo.save(m));
        }).orElse(ResponseEntity.notFound().build());
    }
}
