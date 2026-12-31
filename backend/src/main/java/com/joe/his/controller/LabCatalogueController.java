package com.joe.his.controller;

import com.joe.his.entity.common.ActivityLog;
import com.joe.his.entity.lab.LabControl;
import com.joe.his.entity.lab.LabControlRun;
import com.joe.his.entity.lab.LabLimits;
import com.joe.his.entity.lab.LabTest;
import com.joe.his.service.ActivityService;
import com.joe.his.service.lab.LabCatalogue;
import com.joe.his.service.lab.QualityControl;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** What the laboratory works by: its tests, its time limits and the daily check of the analysers. The orders are in {@link LabController}. */
@RestController
@RequestMapping("/api/lab")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('LAB_VIEW')")
public class LabCatalogueController {

    private static final String EDIT = "@perm.has('LAB_EDIT')";

    private final LabCatalogue catalogue;
    private final QualityControl quality;
    private final ActivityService activity;

    /** Names, units and limits hold nothing about patients, and every page that shows a result needs them. */
    @GetMapping("/catalogue")
    @PreAuthorize("@perm.signedIn()")
    public Map<String, Object> catalogue() { return Map.of("tests", catalogue.all(), "limits", catalogue.limits()); }

    @PostMapping("/tests")
    @PreAuthorize(EDIT)
    public LabTest create(@RequestBody LabCatalogue.TestForm form) { return catalogue.create(form); }

    @PutMapping("/tests/{id}")
    @PreAuthorize(EDIT)
    public LabTest update(@PathVariable Long id, @RequestBody LabCatalogue.TestForm form) { return catalogue.update(id, form); }

    @GetMapping("/tests/{id}/changes")
    public List<ActivityLog> changes(@PathVariable Long id) { return catalogue.changes(id); }

    @PutMapping("/limits")
    @PreAuthorize(EDIT)
    public LabLimits setLimits(@RequestBody LabCatalogue.LimitsForm form) { return catalogue.setLimits(form); }

    // ── Quality control ───────────────────────────────────────────────────────

    @GetMapping("/controls")
    public List<Map<String, Object>> controls(@RequestParam(defaultValue = "30") int days) { return quality.overview(Math.clamp(days, 1, 366)); }

    @PostMapping("/controls")
    @PreAuthorize(EDIT)
    public LabControl create(@RequestBody QualityControl.ControlForm form) { return quality.create(form); }

    @PutMapping("/controls/{id}")
    @PreAuthorize(EDIT)
    public LabControl update(@PathVariable Long id, @RequestBody QualityControl.ControlForm form) { return quality.update(id, form); }

    @GetMapping("/controls/{id}/changes")
    public List<ActivityLog> controlChanges(@PathVariable Long id) { return activity.timeline(QualityControl.CONTROLS, id); }

    @PostMapping("/controls/{id}/runs")
    @PreAuthorize(EDIT)
    public LabControlRun measure(@PathVariable Long id, @RequestBody QualityControl.RunForm form) { return quality.measure(id, form); }

    @PutMapping("/runs/{id}/action")
    @PreAuthorize(EDIT)
    public LabControlRun act(@PathVariable Long id, @RequestBody Map<String, String> body) { return quality.act(id, body.get("action")); }
}
