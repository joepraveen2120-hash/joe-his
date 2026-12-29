package com.joe.his.controller;

import com.joe.his.service.FollowUpService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

import static com.joe.his.util.BodyMapper.id;

/** The Follow-Up page shares the DISCHARGE permissions, as its menu entry already did. */
@RestController
@RequestMapping("/api/followups")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('DISCHARGE_VIEW')")
public class FollowUpController {

    private static final String EDIT = "@perm.has('DISCHARGE_EDIT')";
    /** Nurses and the front desk call the patients and book their visits; a doctor writes the outcome. */
    private static final String CALL = "@perm.has('DISCHARGE_CREATE', 'DISCHARGE_EDIT', 'NURSING_EDIT', 'APPOINTMENTS_EDIT')";

    private final FollowUpService followUps;

    @GetMapping
    public List<Map<String, Object>> worklist() { return followUps.worklist(); }

    @GetMapping("/{id}")
    public Map<String, Object> get(@PathVariable Long id) { return followUps.view(id); }

    @PostMapping("/sync")
    public Map<String, Integer> sync() { return Map.of("created", followUps.sync()); }

    @PostMapping
    @PreAuthorize(CALL)
    public Map<String, Object> create(@RequestBody Map<String, Object> body) { return followUps.view(followUps.create(body).getId()); }

    @PostMapping("/{id}/contacts")
    @PreAuthorize(CALL)
    public Map<String, Object> contact(@PathVariable Long id, @RequestBody Map<String, Object> body) { followUps.contact(id, body); return followUps.view(id); }

    @PostMapping("/{id}/book")
    @PreAuthorize(CALL)
    public Map<String, Object> book(@PathVariable Long id, @RequestBody Map<String, Object> body) { followUps.book(id, id(body, "appointmentId")); return followUps.view(id); }

    @PostMapping("/{id}/reschedule")
    @PreAuthorize(CALL)
    public Map<String, Object> reschedule(@PathVariable Long id, @RequestBody Map<String, Object> body) { followUps.reschedule(id, body); return followUps.view(id); }

    @PostMapping("/{id}/complete")
    @PreAuthorize(EDIT)
    public Map<String, Object> complete(@PathVariable Long id, @RequestBody Map<String, Object> body) { followUps.finish(id, true, body); return followUps.view(id); }

    @PostMapping("/{id}/close")
    @PreAuthorize(CALL)
    public Map<String, Object> close(@PathVariable Long id, @RequestBody Map<String, Object> body) { followUps.finish(id, false, body); return followUps.view(id); }
}
