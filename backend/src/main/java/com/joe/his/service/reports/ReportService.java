package com.joe.his.service.reports;

import com.joe.his.security.PermissionGuard;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

/** The reports for the management. They count; no patient is named in them. */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReportService {

    private final CareReports care;
    private final SupportReports support;
    private final PermissionGuard perm;

    /** @param department only for the reports about clinics, wards, theatre and diagnostics */
    public Report report(String name, LocalDate from, LocalDate to, Long department) {
        Span span = Span.of(from, to);
        return switch (name) {
            case "overview" -> care.overview(span, department);
            case "outpatients" -> care.outpatients(span, department);
            case "inpatients" -> care.inpatients(span, department);
            case "emergency" -> care.emergency(span);
            case "theatre" -> care.theatre(span, department);
            case "diagnostics" -> support.diagnostics(span, department);
            case "pharmacy" -> support.pharmacy(span);
            case "blood-bank" -> support.bloodBank(span);
            case "income" -> {
                if (!perm.has("BILLING_VIEW")) throw ApiException.forbidden("The income is only for those who may see the bills");
                yield support.income(span);
            }
            default -> throw ApiException.notFound("Report");
        };
    }
}
