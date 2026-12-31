package com.joe.his.controller;

import com.joe.his.service.reports.Report;
import com.joe.his.service.reports.ReportService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

/** Figures for the management. */
@RestController
@RequestMapping("/api/reports")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('REPORTS_VIEW')")
public class ReportController {

    private final ReportService reports;

    @GetMapping("/{name}")
    public Report report(@PathVariable String name, @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from, @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                         @RequestParam(required = false) Long departmentId) {
        return reports.report(name, from, to, departmentId);
    }
}
