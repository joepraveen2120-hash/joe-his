package com.joe.his.controller;

import com.joe.his.entity.clinical.Referral;
import com.joe.his.service.EmrService;
import com.joe.his.service.ReferralService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

import static com.joe.his.util.BodyMapper.*;

@RestController
@RequestMapping("/api/emr")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('EMR_VIEW')")
public class EmrController {

    private static final String CREATE = "@perm.has('EMR_CREATE')";
    private static final String EDIT = "@perm.has('EMR_EDIT')";

    private final EmrService emr;
    private final ReferralService referrals;

    // ── Patient record ────────────────────────────────────────────────────────

    @GetMapping("/patients")
    public List<Map<String, Object>> patients() { return emr.patients(); }

    @GetMapping("/patients/{id}")
    public Map<String, Object> record(@PathVariable Long id) { return emr.record(id); }

    @PostMapping("/patients/{id}/problems")
    @PreAuthorize(CREATE)
    public Map<String, Object> addProblem(@PathVariable Long id, @RequestBody Map<String, Object> body) { emr.addProblem(id, body); return emr.record(id); }

    @PutMapping("/patients/{id}/problems/{problemId}")
    @PreAuthorize(EDIT)
    public Map<String, Object> updateProblem(@PathVariable Long id, @PathVariable Long problemId, @RequestBody Map<String, Object> body) {
        emr.setProblemResolved(id, problemId, bool(body, "resolved"));
        return emr.record(id);
    }

    @PostMapping("/patients/{id}/allergies")
    @PreAuthorize(CREATE)
    public Map<String, Object> addAllergy(@PathVariable Long id, @RequestBody Map<String, Object> body) { emr.addAllergy(id, body); return emr.record(id); }

    @PutMapping("/patients/{id}/allergies/{allergyId}")
    @PreAuthorize(EDIT)
    public Map<String, Object> updateAllergy(@PathVariable Long id, @PathVariable Long allergyId, @RequestBody Map<String, Object> body) {
        emr.setAllergyActive(id, allergyId, bool(body, "active"));
        return emr.record(id);
    }

    // ── Cross-specialty referrals ─────────────────────────────────────────────

    @GetMapping("/referrals")
    public List<Referral> referrals() { return referrals.all(); }

    @PostMapping("/referrals")
    @PreAuthorize(CREATE)
    public Referral request(@RequestBody Map<String, Object> body) { return referrals.request(body); }

    @PostMapping("/referrals/{id}/accept")
    @PreAuthorize(EDIT)
    public Referral accept(@PathVariable Long id, @RequestBody Map<String, Object> body) { return referrals.accept(id, body); }

    @PostMapping("/referrals/{id}/respond")
    @PreAuthorize(EDIT)
    public Referral respond(@PathVariable Long id, @RequestBody Map<String, Object> body) { return referrals.respond(id, body); }

    @PostMapping("/referrals/{id}/decline")
    @PreAuthorize(EDIT)
    public Referral decline(@PathVariable Long id, @RequestBody Map<String, Object> body) { return referrals.stop(id, true, required(body, "reason", "Reason")); }

    @PostMapping("/referrals/{id}/cancel")
    @PreAuthorize(EDIT)
    public Referral cancel(@PathVariable Long id, @RequestBody Map<String, Object> body) { return referrals.stop(id, false, required(body, "reason", "Reason")); }
}
