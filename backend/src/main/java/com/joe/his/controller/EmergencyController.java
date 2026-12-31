package com.joe.his.controller;

import com.joe.his.service.emergency.EmergencyService;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static com.joe.his.util.BodyMapper.required;
import static com.joe.his.util.BodyMapper.str;

/** The emergency department. Every change answers with the whole visit as it is afterwards. */
@RestController
@RequestMapping("/api/emergency")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('EMERGENCY_VIEW')")
public class EmergencyController {

    private static final String CREATE = "@perm.has('EMERGENCY_CREATE')";
    private static final String EDIT = "@perm.has('EMERGENCY_EDIT')";

    private final EmergencyService emergency;

    /** Without dates: everybody who is here now. */
    @GetMapping
    public List<Map<String, Object>> list(@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                          @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return from == null ? emergency.board() : emergency.between(from, to == null ? HisClock.today() : to);
    }

    @GetMapping("/{id}")
    public Map<String, Object> get(@PathVariable Long id) { return emergency.view(id); }

    @PostMapping
    @PreAuthorize(CREATE)
    public Map<String, Object> arrive(@RequestBody Map<String, Object> body) { return emergency.view(emergency.arrive(body).getId()); }

    @PostMapping("/{id}/identify")
    @PreAuthorize(CREATE)
    public Map<String, Object> identify(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.identify(id, body);
        return emergency.view(id);
    }

    /** The desk brings a patient to a place too. */
    @PostMapping("/{id}/place")
    @PreAuthorize(CREATE)
    public Map<String, Object> move(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.move(id, str(body, "place"));
        return emergency.view(id);
    }

    @PostMapping("/{id}/triage")
    @PreAuthorize(EDIT)
    public Map<String, Object> triage(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.triage(id, body);
        return emergency.view(id);
    }

    @PostMapping("/{id}/doctor")
    @PreAuthorize(EDIT)
    public Map<String, Object> takeOver(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.takeOver(id, body);
        return emergency.view(id);
    }

    @PutMapping("/{id}/assessment")
    @PreAuthorize(EDIT)
    public Map<String, Object> assess(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.assess(id, body);
        return emergency.view(id);
    }

    @PostMapping("/{id}/observations")
    @PreAuthorize(EDIT)
    public Map<String, Object> observe(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.observe(id, body);
        return emergency.view(id);
    }

    @PostMapping("/{id}/treatments")
    @PreAuthorize(EDIT)
    public Map<String, Object> order(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.order(id, body);
        return emergency.view(id);
    }

    @PostMapping("/{id}/treatments/{treatmentId}/done")
    @PreAuthorize(EDIT)
    public Map<String, Object> carryOut(@PathVariable Long id, @PathVariable Long treatmentId, @RequestBody Map<String, Object> body) {
        emergency.carryOut(id, treatmentId, body);
        return emergency.view(id);
    }

    @PostMapping("/{id}/treatments/{treatmentId}/cancel")
    @PreAuthorize(EDIT)
    public Map<String, Object> cancel(@PathVariable Long id, @PathVariable Long treatmentId, @RequestBody Map<String, Object> body) {
        emergency.cancelTreatment(id, treatmentId, required(body, "reason", "The reason"));
        return emergency.view(id);
    }

    @PostMapping("/{id}/notes")
    @PreAuthorize(EDIT)
    public Map<String, Object> note(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.note(id, body);
        return emergency.view(id);
    }

    /** @param body pathway: one of Pathways, or nothing to end it */
    @PostMapping("/{id}/pathway")
    @PreAuthorize(EDIT)
    public Map<String, Object> pathway(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.startPathway(id, str(body, "pathway"));
        return emergency.view(id);
    }

    @PostMapping("/{id}/pathway/step")
    @PreAuthorize(EDIT)
    public Map<String, Object> pathwayStep(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.pathwayStep(id, body);
        return emergency.view(id);
    }

    @PutMapping("/{id}/legal")
    @PreAuthorize(EDIT)
    public Map<String, Object> legal(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.legal(id, body);
        return emergency.view(id);
    }

    @PostMapping("/{id}/end")
    @PreAuthorize(EDIT)
    public Map<String, Object> end(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        emergency.end(id, body);
        return emergency.view(id);
    }

    @PostMapping("/{id}/take-back")
    @PreAuthorize(EDIT)
    public Map<String, Object> takeBack(@PathVariable Long id) {
        emergency.takeBack(id);
        return emergency.view(id);
    }
}
