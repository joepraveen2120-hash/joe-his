package com.joe.his.controller;

import com.joe.his.entity.adt.Admission;
import com.joe.his.service.DischargeService;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

import static com.joe.his.util.BodyMapper.*;

@RestController
@RequestMapping("/api/discharges")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('DISCHARGE_VIEW')")
public class DischargeController {

    private static final String EDIT = "@perm.has('DISCHARGE_EDIT')";
    /** Steps that ward nurses usually do themselves. */
    private static final String WARD = "@perm.has('DISCHARGE_EDIT', 'NURSING_EDIT')";
    /** Letting the patient go: also the front desk, which can already discharge in Admission. */
    private static final String RELEASE = "@perm.has('DISCHARGE_EDIT', 'ADT_EDIT')";

    private final DischargeService discharges;

    @GetMapping
    public List<Map<String, Object>> worklist() { return discharges.worklist(); }

    @GetMapping("/candidates")
    public List<Admission> candidates() { return discharges.candidates(); }

    @GetMapping("/{id}")
    public Map<String, Object> get(@PathVariable Long id) { return discharges.view(id); }

    @PostMapping
    @PreAuthorize("@perm.has('DISCHARGE_CREATE')")
    public Map<String, Object> start(@RequestBody Map<String, Object> body) {
        if (id(body, "admissionId") == null) throw ApiException.badRequest("Choose a patient");
        return discharges.view(discharges.start(id(body, "admissionId"), body).getId());
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize(EDIT)
    public Map<String, Object> cancel(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        discharges.cancel(id, required(body, "reason", "Reason"));
        return discharges.view(id);
    }

    @GetMapping("/{id}/summary-draft")
    public Map<String, Object> draft(@PathVariable Long id) { return discharges.draftSummary(id); }

    @PutMapping("/{id}/summary")
    @PreAuthorize(EDIT)
    public Map<String, Object> saveSummary(@PathVariable Long id, @RequestBody Map<String, Object> body) { discharges.saveSummary(id, body); return discharges.view(id); }

    @PostMapping("/{id}/summary/approve")
    @PreAuthorize(EDIT)
    public Map<String, Object> approveSummary(@PathVariable Long id) { discharges.approveSummary(id); return discharges.view(id); }

    @PostMapping("/{id}/summary/reopen")
    @PreAuthorize(EDIT)
    public Map<String, Object> reopenSummary(@PathVariable Long id) { discharges.reopenSummary(id); return discharges.view(id); }

    /** Each department clears with its own module permission; the service checks which one is needed. */
    @PostMapping("/{id}/clearances/{department}")
    public Map<String, Object> clear(@PathVariable Long id, @PathVariable String department, @RequestBody Map<String, Object> body) {
        discharges.clear(id, department, body);
        return discharges.view(id);
    }

    @PutMapping("/{id}/details")
    @PreAuthorize(EDIT)
    public Map<String, Object> details(@PathVariable Long id, @RequestBody Map<String, Object> body) { discharges.saveDetails(id, body); return discharges.view(id); }

    @PostMapping("/{id}/counselling")
    @PreAuthorize(WARD)
    public Map<String, Object> counsel(@PathVariable Long id, @RequestBody Map<String, Object> body) { discharges.counsel(id, body); return discharges.view(id); }

    @PostMapping("/{id}/gate-pass")
    @PreAuthorize(RELEASE)
    public Map<String, Object> gatePass(@PathVariable Long id, @RequestBody Map<String, Object> body) { discharges.issueGatePass(id, body); return discharges.view(id); }

    @PostMapping("/{id}/exit")
    @PreAuthorize(RELEASE)
    public Map<String, Object> exit(@PathVariable Long id) { discharges.exit(id); return discharges.view(id); }

    @PostMapping("/{id}/bed-cleaned")
    @PreAuthorize(WARD)
    public Map<String, Object> bedCleaned(@PathVariable Long id) { discharges.bedCleaned(id); return discharges.view(id); }
}
