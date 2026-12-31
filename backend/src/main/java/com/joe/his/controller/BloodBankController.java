package com.joe.his.controller;

import com.joe.his.entity.bloodbank.BloodUnit;
import com.joe.his.service.bloodbank.*;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static com.joe.his.util.BodyMapper.*;

/** The blood bank. The wards ask for blood and give it; donors, tests and the stock belong to the bank alone. */
@RestController
@RequestMapping("/api/blood-bank")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('BLOODBANK_VIEW')")
public class BloodBankController {

    private static final String CREATE = "@perm.has('BLOODBANK_CREATE')";
    private static final String EDIT = "@perm.has('BLOODBANK_EDIT')";

    private final BloodRequestService requests;
    private final BloodStockService stock;
    private final BloodDonorService donors;

    // ── Requests ──────────────────────────────────────────────────────────────

    @GetMapping("/requests")
    public List<Map<String, Object>> requests(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                              @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        stock.freeOld();
        return requests.list(from, to == null ? HisClock.today() : to);
    }

    @GetMapping("/patients/{patientId}")
    public List<Map<String, Object>> ofPatient(@PathVariable Long patientId) { return requests.ofPatient(patientId); }

    @GetMapping("/requests/{id}")
    public Map<String, Object> request(@PathVariable Long id) { return requests.view(id); }

    @PostMapping("/requests")
    @PreAuthorize(CREATE)
    public Map<String, Object> ask(@RequestBody Map<String, Object> body) { return requests.view(requests.request(body).getId()); }

    @PostMapping("/requests/{id}/close")
    @PreAuthorize(CREATE)
    public Map<String, Object> close(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        requests.close(id, required(body, "reason", "The reason"));
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/sample")
    @PreAuthorize(EDIT)
    public Map<String, Object> sample(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        requests.sample(id, body);
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/group")
    @PreAuthorize(EDIT)
    public Map<String, Object> group(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        requests.group(id, body);
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/match")
    @PreAuthorize(EDIT)
    public Map<String, Object> match(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        requests.match(id, body);
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/issue")
    @PreAuthorize(EDIT)
    public Map<String, Object> issue(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        requests.issue(id, body);
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/issue-at-once")
    @PreAuthorize(EDIT)
    public Map<String, Object> issueUnmatched(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        requests.issueUnmatched(id, body);
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/units/{matchId}/free")
    @PreAuthorize(EDIT)
    public Map<String, Object> free(@PathVariable Long id, @PathVariable Long matchId, @RequestBody Map<String, Object> body) {
        requests.free(id, matchId, required(body, "reason", "The reason"));
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/units/{matchId}/match")
    @PreAuthorize(EDIT)
    public Map<String, Object> matchLater(@PathVariable Long id, @PathVariable Long matchId, @RequestBody Map<String, Object> body) {
        requests.matchLater(id, matchId, str(body, "result"));
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/units/{matchId}/back")
    @PreAuthorize(EDIT)
    public Map<String, Object> giveBack(@PathVariable Long id, @PathVariable Long matchId, @RequestBody Map<String, Object> body) {
        requests.giveBack(id, matchId, body);
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/units/{matchId}/finding")
    @PreAuthorize(EDIT)
    public Map<String, Object> finding(@PathVariable Long id, @PathVariable Long matchId, @RequestBody Map<String, Object> body) {
        requests.finding(id, matchId, required(body, "finding", "What you found"));
        return requests.view(id);
    }

    // ── At the bed ────────────────────────────────────────────────────────────

    @PostMapping("/requests/{id}/units/{matchId}/start")
    @PreAuthorize(CREATE)
    public Map<String, Object> start(@PathVariable Long id, @PathVariable Long matchId, @RequestBody Map<String, Object> body) {
        requests.start(id, matchId, body);
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/units/{matchId}/reading")
    @PreAuthorize(CREATE)
    public Map<String, Object> reading(@PathVariable Long id, @PathVariable Long matchId, @RequestBody Map<String, Object> body) {
        requests.reading(id, matchId, body);
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/units/{matchId}/finish")
    @PreAuthorize(CREATE)
    public Map<String, Object> finish(@PathVariable Long id, @PathVariable Long matchId, @RequestBody Map<String, Object> body) {
        requests.finish(id, matchId, body);
        return requests.view(id);
    }

    @PostMapping("/requests/{id}/units/{matchId}/reaction")
    @PreAuthorize(CREATE)
    public Map<String, Object> react(@PathVariable Long id, @PathVariable Long matchId, @RequestBody Map<String, Object> body) {
        requests.react(id, matchId, body);
        return requests.view(id);
    }

    // ── Stock ─────────────────────────────────────────────────────────────────

    @GetMapping("/stock")
    public Map<String, Object> stock() {
        stock.freeOld();
        return stock.stock();
    }

    @GetMapping("/units/{id}")
    @PreAuthorize(EDIT)
    public Map<String, Object> unit(@PathVariable Long id) { return stock.unit(id); }

    @PostMapping("/units")
    @PreAuthorize(EDIT)
    public BloodUnit receive(@RequestBody Map<String, Object> body) { return stock.receive(body); }

    @PostMapping("/units/{id}/discard")
    @PreAuthorize(EDIT)
    public Map<String, Object> discard(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        stock.discard(id, required(body, "reason", "The reason"));
        return stock.unit(id);
    }

    @PostMapping("/units/{id}/store")
    @PreAuthorize(EDIT)
    public Map<String, Object> store(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        stock.store(id, required(body, "storedIn", "The place"));
        return stock.unit(id);
    }

    @PostMapping("/units/discard-expired")
    @PreAuthorize(EDIT)
    public Map<String, Object> discardExpired() { return Map.of("discarded", stock.discardExpired()); }

    /** Which patient got which unit, and what was thrown away. */
    @GetMapping("/register")
    @PreAuthorize(EDIT)
    public Map<String, Object> register(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from, @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return Map.of("uses", stock.register(from, to), "discarded", stock.discarded(from, to));
    }

    // ── Donors ────────────────────────────────────────────────────────────────

    @GetMapping("/donors")
    @PreAuthorize(EDIT)
    public List<Map<String, Object>> donors() { return donors.list(); }

    @GetMapping("/donors/{id}")
    @PreAuthorize(EDIT)
    public Map<String, Object> donor(@PathVariable Long id) { return donors.view(id); }

    @PostMapping("/donors")
    @PreAuthorize(EDIT)
    public Map<String, Object> register(@RequestBody Map<String, Object> body) { return donors.view(donors.save(null, body).getId()); }

    @PutMapping("/donors/{id}")
    @PreAuthorize(EDIT)
    public Map<String, Object> change(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        donors.save(id, body);
        return donors.view(id);
    }

    @PostMapping("/donors/{id}/defer")
    @PreAuthorize(EDIT)
    public Map<String, Object> defer(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        donors.defer(id, body);
        return donors.view(id);
    }

    @PostMapping("/donors/{id}/allow")
    @PreAuthorize(EDIT)
    public Map<String, Object> allow(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        donors.allow(id, required(body, "reason", "The reason"));
        return donors.view(id);
    }

    @PostMapping("/donors/{id}/check")
    @PreAuthorize(EDIT)
    public Map<String, Object> check(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        donors.check(id, body);
        return donors.view(id);
    }

    // ── Donations ─────────────────────────────────────────────────────────────

    @GetMapping("/donations")
    @PreAuthorize(EDIT)
    public List<Map<String, Object>> donations(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from, @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) { return donors.donations(from, to); }

    /** @param step take, tests, release, reject or stop */
    @PostMapping("/donations/{id}/{step:take|tests|release|reject|stop}")
    @PreAuthorize(EDIT)
    public Map<String, Object> donation(@PathVariable Long id, @PathVariable String step, @RequestBody Map<String, Object> body) {
        switch (step) {
            case "take" -> donors.take(id, body);
            case "tests" -> donors.test(id, body);
            case "release" -> donors.release(id, bool(body, "sure"));
            case "reject" -> donors.reject(id, required(body, "reason", "The reason"));
            default -> donors.giveUp(id, required(body, "reason", "The reason"));
        }
        return donors.donation(id);
    }
}
