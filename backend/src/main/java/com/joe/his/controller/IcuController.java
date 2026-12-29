package com.joe.his.controller;

import com.joe.his.entity.master.Bed;
import com.joe.his.service.icu.IcuService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

import static com.joe.his.util.BodyMapper.required;

@RestController
@RequestMapping("/api/icu")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('ICU_VIEW')")
public class IcuController {

    private static final String CREATE = "@perm.has('ICU_CREATE')";
    private static final String EDIT = "@perm.has('ICU_EDIT')";

    private final IcuService icu;

    @GetMapping("/stays")
    public List<Map<String, Object>> worklist() { return icu.worklist(); }

    @GetMapping("/beds")
    public List<Bed> beds() { return icu.icuBeds(); }

    @GetMapping("/stays/{id}")
    public Map<String, Object> get(@PathVariable Long id) { return icu.view(id); }

    /** Any ward can ask for an ICU bed, so this also accepts IPD and nursing staff. */
    @PostMapping("/stays")
    @PreAuthorize("@perm.has('ICU_CREATE', 'IPD_CREATE', 'NURSING_CREATE')")
    public Map<String, Object> request(@RequestBody Map<String, Object> body) { return icu.view(icu.request(body).getId()); }

    @PostMapping("/stays/{id}/accept")
    @PreAuthorize(EDIT)
    public Map<String, Object> accept(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        icu.accept(id, body);
        return icu.view(id);
    }

    @PostMapping("/stays/{id}/decline")
    @PreAuthorize(EDIT)
    public Map<String, Object> decline(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        icu.decline(id, required(body, "declineReason", "Reason"));
        return icu.view(id);
    }

    /** @param section flowsheet, scores, abg, ventilation, infusions, devices, bundles, rounds or counselling */
    @PostMapping("/stays/{id}/entries/{section}")
    @PreAuthorize(CREATE)
    public Map<String, Object> addEntry(@PathVariable Long id, @PathVariable String section, @RequestBody Map<String, Object> body) {
        icu.addEntry(id, section, body);
        return icu.view(id);
    }

    @PutMapping("/stays/{id}/infusions/{infusionId}")
    @PreAuthorize(EDIT)
    public Map<String, Object> changeInfusion(@PathVariable Long id, @PathVariable Long infusionId, @RequestBody Map<String, Object> body) {
        icu.changeInfusion(id, infusionId, body);
        return icu.view(id);
    }

    @PostMapping("/stays/{id}/devices/{deviceId}/remove")
    @PreAuthorize(EDIT)
    public Map<String, Object> removeDevice(@PathVariable Long id, @PathVariable Long deviceId, @RequestBody Map<String, Object> body) {
        icu.removeDevice(id, deviceId, body);
        return icu.view(id);
    }

    @PostMapping("/stays/{id}/end")
    @PreAuthorize(EDIT)
    public Map<String, Object> end(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        icu.end(id, body);
        return icu.view(id);
    }
}
