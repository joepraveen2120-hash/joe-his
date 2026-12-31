package com.joe.his.controller;

import com.joe.his.entity.common.ActivityLog;
import com.joe.his.entity.common.HospitalSettings;
import com.joe.his.service.ActivityService;
import com.joe.his.service.HospitalRules;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** The name of the hospital and the rules it works by. */
@RestController
@RequestMapping("/api/settings")
@RequiredArgsConstructor
public class SettingsController {

    private final HospitalRules rules;
    private final ActivityService activity;

    /** Every page needs them: the name stands on the papers, the limits decide what is late. */
    @GetMapping
    @PreAuthorize("@perm.signedIn()")
    public HospitalSettings get() { return rules.get(); }

    @PutMapping
    @PreAuthorize("@perm.has('SETTINGS_EDIT')")
    public HospitalSettings save(@RequestBody HospitalRules.Form form) { return rules.save(form); }

    @GetMapping("/changes")
    @PreAuthorize("@perm.has('SETTINGS_VIEW')")
    public List<ActivityLog> changes() { return activity.timeline(HospitalRules.LOG, HospitalSettings.ONLY); }
}
