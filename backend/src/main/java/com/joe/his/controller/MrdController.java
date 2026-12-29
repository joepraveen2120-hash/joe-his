package com.joe.his.controller;

import com.joe.his.service.MrdService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.format.annotation.DateTimeFormat.ISO;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/mrd")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('MRD_VIEW')")
public class MrdController {

    private static final String EDIT = "@perm.has('MRD_EDIT')";

    private final MrdService mrd;

    @GetMapping("/files")
    public List<Map<String, Object>> worklist() { return mrd.worklist(); }

    @GetMapping("/statistics")
    public Map<String, Object> statistics(@RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate from,
                                          @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate to) {
        LocalDate end = to != null ? to : LocalDate.now();
        return mrd.statistics(from != null ? from : end.minusDays(89), end);
    }

    /** Opens files for discharges that have none yet. */
    @PostMapping("/sync")
    @PreAuthorize("@perm.has('MRD_CREATE')")
    public Map<String, Integer> sync() { return Map.of("created", mrd.sync()); }

    @GetMapping("/files/{id}")
    public Map<String, Object> get(@PathVariable Long id) { return mrd.view(id); }

    @PostMapping("/files/{id}/receive")
    @PreAuthorize(EDIT)
    public Map<String, Object> receive(@PathVariable Long id, @RequestBody Map<String, Object> body) { mrd.receive(id, body); return mrd.view(id); }

    @PostMapping("/files/{id}/recheck")
    @PreAuthorize(EDIT)
    public Map<String, Object> recheck(@PathVariable Long id) { mrd.recheck(id); return mrd.view(id); }

    @PostMapping("/files/{id}/documents")
    @PreAuthorize(EDIT)
    public Map<String, Object> addDocument(@PathVariable Long id, @RequestBody Map<String, Object> body) { mrd.addDocument(id, body); return mrd.view(id); }

    @PutMapping("/files/{id}/documents/{itemId}")
    @PreAuthorize(EDIT)
    public Map<String, Object> updateDocument(@PathVariable Long id, @PathVariable Long itemId, @RequestBody Map<String, Object> body) {
        mrd.updateDocument(id, itemId, body);
        return mrd.view(id);
    }

    @PostMapping("/files/{id}/codes")
    @PreAuthorize(EDIT)
    public Map<String, Object> addCode(@PathVariable Long id, @RequestBody Map<String, Object> body) { mrd.addCode(id, body); return mrd.view(id); }

    @DeleteMapping("/files/{id}/codes/{codeId}")
    @PreAuthorize(EDIT)
    public Map<String, Object> removeCode(@PathVariable Long id, @PathVariable Long codeId) { mrd.removeCode(id, codeId); return mrd.view(id); }

    @PostMapping("/files/{id}/finish-coding")
    @PreAuthorize(EDIT)
    public Map<String, Object> finishCoding(@PathVariable Long id) { mrd.finishCoding(id); return mrd.view(id); }

    @PostMapping("/files/{id}/audit")
    @PreAuthorize(EDIT)
    public Map<String, Object> audit(@PathVariable Long id, @RequestBody Map<String, Object> body) { mrd.audit(id, body); return mrd.view(id); }

    @PostMapping("/files/{id}/archive")
    @PreAuthorize(EDIT)
    public Map<String, Object> archive(@PathVariable Long id, @RequestBody Map<String, Object> body) { mrd.archive(id, body); return mrd.view(id); }

    @PostMapping("/files/{id}/issue")
    @PreAuthorize(EDIT)
    public Map<String, Object> issue(@PathVariable Long id, @RequestBody Map<String, Object> body) { mrd.issue(id, body); return mrd.view(id); }

    @PostMapping("/files/{id}/return")
    @PreAuthorize(EDIT)
    public Map<String, Object> returnFile(@PathVariable Long id, @RequestBody Map<String, Object> body) { mrd.returnFile(id, body); return mrd.view(id); }
}
