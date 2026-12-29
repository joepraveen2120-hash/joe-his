package com.joe.his.controller;

import com.joe.his.entity.adt.Admission;
import com.joe.his.service.InsuranceService;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

import static com.joe.his.util.BodyMapper.*;

@RestController
@RequestMapping("/api/insurance")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('INSURANCE_VIEW')")
public class InsuranceController {

    private static final String CREATE = "@perm.has('INSURANCE_CREATE')";
    private static final String EDIT = "@perm.has('INSURANCE_EDIT')";

    private final InsuranceService insurance;

    @GetMapping("/cases")
    public List<Map<String, Object>> worklist() { return insurance.worklist(); }

    @GetMapping("/without-case")
    public List<Admission> withoutCase() { return insurance.withoutCase(); }

    @GetMapping("/cases/{id}")
    public Map<String, Object> get(@PathVariable Long id) { return insurance.view(id); }

    @PostMapping("/cases")
    @PreAuthorize(CREATE)
    public Map<String, Object> open(@RequestBody Map<String, Object> body) {
        if (id(body, "admissionId") == null) throw ApiException.badRequest("Choose an admission");
        return insurance.view(insurance.open(id(body, "admissionId"), body).getId());
    }

    @PutMapping("/cases/{id}")
    @PreAuthorize(EDIT)
    public Map<String, Object> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        insurance.update(id, body);
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/eligibility")
    @PreAuthorize(EDIT)
    public Map<String, Object> eligibility(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        insurance.checkEligibility(id, body);
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/cancel")
    @PreAuthorize(EDIT)
    public Map<String, Object> cancel(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        insurance.cancel(id, required(body, "reason", "Reason"));
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/preauths")
    @PreAuthorize(CREATE)
    public Map<String, Object> submitPreAuth(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        insurance.submitPreAuth(id, body);
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/preauths/{preAuthId}/decision")
    @PreAuthorize(EDIT)
    public Map<String, Object> decidePreAuth(@PathVariable Long id, @PathVariable Long preAuthId, @RequestBody Map<String, Object> body) {
        insurance.decidePreAuth(preAuthId, body);
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/queries")
    @PreAuthorize(EDIT)
    public Map<String, Object> raiseQuery(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        insurance.raiseQuery(id, body);
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/queries/{queryId}/answer")
    @PreAuthorize(EDIT)
    public Map<String, Object> answerQuery(@PathVariable Long id, @PathVariable Long queryId, @RequestBody Map<String, Object> body) {
        insurance.answerQuery(queryId, body);
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/documents")
    @PreAuthorize(EDIT)
    public Map<String, Object> addDocument(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        insurance.addDocument(id, body);
        return insurance.view(id);
    }

    @PutMapping("/cases/{id}/documents/{documentId}")
    @PreAuthorize(EDIT)
    public Map<String, Object> markDocument(@PathVariable Long id, @PathVariable Long documentId, @RequestBody Map<String, Object> body) {
        insurance.markDocument(documentId, body);
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/claim")
    @PreAuthorize(EDIT)
    public Map<String, Object> submitClaim(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        insurance.submitClaim(id, body);
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/claim/decision")
    @PreAuthorize(EDIT)
    public Map<String, Object> decideClaim(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        insurance.decideClaim(id, body);
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/claim/settlement")
    @PreAuthorize(EDIT)
    public Map<String, Object> settle(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        insurance.settle(id, body);
        return insurance.view(id);
    }

    @PostMapping("/cases/{id}/claim/accept-rejection")
    @PreAuthorize(EDIT)
    public Map<String, Object> acceptRejection(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        insurance.acceptRejection(id, body);
        return insurance.view(id);
    }
}
