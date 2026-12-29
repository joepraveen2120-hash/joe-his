package com.joe.his.controller;

import com.joe.his.entity.billing.Bill;
import com.joe.his.repository.billing.BillRepository;
import com.joe.his.service.billing.BillingService;
import com.joe.his.service.billing.BillingWorklistService;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.format.annotation.DateTimeFormat.ISO;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static com.joe.his.util.BodyMapper.*;

@RestController
@RequestMapping("/api/billing")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('BILLING_VIEW')")
public class BillingController {

    private static final String CREATE = "@perm.has('BILLING_CREATE')";
    private static final String EDIT = "@perm.has('BILLING_EDIT')";

    private final BillingService billing;
    private final BillingWorklistService worklists;
    private final BillRepository billRepo;

    // ── Lists ─────────────────────────────────────────────────────────────────

    @GetMapping("/inpatients")
    public List<Map<String, Object>> inpatients() { return worklists.inpatients(); }

    @GetMapping("/outpatients")
    public List<Map<String, Object>> outpatients(@RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate from,
                                                 @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate to) {
        return worklists.outpatients(orToday(from), orToday(to));
    }

    @GetMapping("/bills")
    public List<Bill> bills(@RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate from,
                            @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate to) {
        return billRepo.findBetween((from != null ? from : LocalDate.now().minusDays(30)).atStartOfDay(), orToday(to).plusDays(1).atStartOfDay());
    }

    @GetMapping("/receipts")
    public List<Map<String, Object>> receipts(@RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate from,
                                              @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate to) {
        return worklists.receipts(orToday(from), orToday(to));
    }

    @GetMapping("/summary")
    public Map<String, Object> summary(@RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate from,
                                       @RequestParam(required = false) @DateTimeFormat(iso = ISO.DATE) LocalDate to) {
        return worklists.summary(from != null ? from : LocalDate.now().minusDays(13), orToday(to));
    }

    // ── One bill ──────────────────────────────────────────────────────────────

    @GetMapping("/bills/{id}")
    public Map<String, Object> get(@PathVariable Long id) { return billing.view(id); }

    /** Opens the bill of an admission, an OPD visit or a walk-in patient, creating it if needed. */
    @PostMapping("/open")
    @PreAuthorize(CREATE)
    public Map<String, Object> open(@RequestBody Map<String, Object> body) {
        Bill bill;
        if (id(body, "admissionId") != null) bill = billing.openForAdmission(id(body, "admissionId"));
        else if (id(body, "appointmentId") != null) bill = billing.openForAppointment(id(body, "appointmentId"));
        else if (id(body, "patientId") != null) bill = billing.openWalkIn(id(body, "patientId"));
        else throw ApiException.badRequest("Choose an admission, a visit or a patient");
        return billing.view(bill.getId());
    }

    @PostMapping("/bills/{id}/refresh")
    @PreAuthorize(EDIT)
    public Map<String, Object> refresh(@PathVariable Long id) { billing.refresh(id); return billing.view(id); }

    @PostMapping("/bills/{id}/items")
    @PreAuthorize(EDIT)
    public Map<String, Object> addItem(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        billing.addItem(id, body);
        return billing.view(id);
    }

    /** Changes quantity, price or discount; {"active": false} takes the charge off the bill. */
    @PutMapping("/bills/{id}/items/{itemId}")
    @PreAuthorize(EDIT)
    public Map<String, Object> updateItem(@PathVariable Long id, @PathVariable Long itemId, @RequestBody Map<String, Object> body) {
        billing.updateItem(id, itemId, body);
        return billing.view(id);
    }

    @PostMapping("/bills/{id}/concession")
    @PreAuthorize(EDIT)
    public Map<String, Object> concession(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        billing.setConcession(id, body);
        return billing.view(id);
    }

    @PostMapping("/bills/{id}/finalize")
    @PreAuthorize(EDIT)
    public Map<String, Object> finalizeBill(@PathVariable Long id) { billing.finalizeBill(id); return billing.view(id); }

    @PostMapping("/bills/{id}/reopen")
    @PreAuthorize(EDIT)
    public Map<String, Object> reopen(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        billing.reopen(id, required(body, "reason", "Reason"));
        return billing.view(id);
    }

    @PostMapping("/bills/{id}/cancel")
    @PreAuthorize(EDIT)
    public Map<String, Object> cancel(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        billing.cancel(id, required(body, "reason", "Reason"));
        return billing.view(id);
    }

    @PostMapping("/bills/{id}/payments")
    @PreAuthorize(CREATE)
    public Map<String, Object> collect(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        billing.collect(id, body);
        return billing.view(id);
    }

    @PostMapping("/bills/{id}/refunds")
    @PreAuthorize(EDIT)
    public Map<String, Object> refund(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        billing.refund(id, body);
        return billing.view(id);
    }

    private static LocalDate orToday(LocalDate d) { return d != null ? d : LocalDate.now(); }
}
