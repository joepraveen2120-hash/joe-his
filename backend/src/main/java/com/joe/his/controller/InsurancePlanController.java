package com.joe.his.controller;

import com.joe.his.entity.master.InsurancePlan;
import com.joe.his.repository.InsurancePlanRepository;
import com.joe.his.repository.PayerRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/insurance-plans")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class InsurancePlanController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT')";

    private final InsurancePlanRepository planRepo;
    private final PayerRepository payerRepo;

    @GetMapping
    public List<InsurancePlan> getAll() { return planRepo.findAll(); }

    @GetMapping("/active")
    public List<InsurancePlan> getActive() { return planRepo.findByStatusOrderById("ACTIVE"); }

    @GetMapping("/payer/{payerId}")
    public List<InsurancePlan> getByPayer(@PathVariable Long payerId) {
        return planRepo.findByPayerIdOrderById(payerId);
    }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<?> create(@RequestBody InsurancePlan plan) {
        if (planRepo.existsByPlanCode(plan.getPlanCode()))
            return ResponseEntity.badRequest().body("Plan code already exists");
        if (plan.getPayer() != null && plan.getPayer().getId() != null)
            payerRepo.findById(plan.getPayer().getId()).ifPresent(plan::setPayer);
        return ResponseEntity.ok(planRepo.save(plan));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody InsurancePlan updated) {
        return planRepo.findById(id).map(p -> {
            p.setPlanName(updated.getPlanName());
            if (updated.getPayer() != null && updated.getPayer().getId() != null)
                payerRepo.findById(updated.getPayer().getId()).ifPresent(p::setPayer);
            p.setCoverageType(updated.getCoverageType());
            p.setAnnualLimit(updated.getAnnualLimit());
            p.setOpdLimit(updated.getOpdLimit());
            p.setIpdLimit(updated.getIpdLimit());
            p.setCopayPercent(updated.getCopayPercent());
            p.setCoveragePercent(updated.getCoveragePercent());
            p.setExclusions(updated.getExclusions());
            p.setNotes(updated.getNotes());
            p.setStatus(updated.getStatus());
            return ResponseEntity.ok(planRepo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }
}
