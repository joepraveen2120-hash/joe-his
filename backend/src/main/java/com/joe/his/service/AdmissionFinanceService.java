package com.joe.his.service;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.master.Payer;
import com.joe.his.repository.PayerRepository;
import com.joe.his.service.billing.BillingService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.joe.his.util.BodyMapper.*;

/** Carries the payment details typed in the admission wizard into Billing and Insurance. */
@Service
@RequiredArgsConstructor
@Transactional
public class AdmissionFinanceService {

    private final BillingService billing;
    private final InsuranceService insurance;
    private final PayerRepository payerRepo;

    public void afterAdmit(Admission a, Map<String, Object> body) {
        Long billId = billing.openForAdmission(a.getId()).getId();

        if (bool(body, "depositCollected") && money(body, "depositAmount") != null) {
            Map<String, Object> advance = new HashMap<>();
            advance.put("amount", money(body, "depositAmount"));
            advance.put("mode", "CASH");
            advance.put("reference", str(body, "depositReceiptNo"));
            advance.put("remarks", "Deposit at admission");
            billing.collect(billId, advance);
        }

        String provider = str(body, "insuranceProvider");
        // An unknown insurer name opens no case; the admission then waits in Insurance under "Without a case"
        findPayer(provider).ifPresent(payer -> {
            Map<String, Object> policy = new HashMap<>();
            policy.put("payerId", payer.getId());
            policy.put("policyNumber", str(body, "insurancePolicyNumber") != null ? str(body, "insurancePolicyNumber") : str(body, "authorizationRef"));
            policy.put("sumInsured", money(body, "coverageLimit"));
            policy.put("remarks", Stream.of(str(body, "insuranceApprovalCode") != null ? "Approval code given at admission: " + str(body, "insuranceApprovalCode") : null, str(body, "payerNotes"))
                    .filter(s -> s != null).collect(Collectors.joining(". ")));
            insurance.open(a.getId(), policy);
        });
    }

    private Optional<Payer> findPayer(String name) {
        if (name == null) return Optional.empty();
        return payerRepo.findByStatusOrderById("ACTIVE").stream().filter(p -> !"CASH".equals(p.getPayerType()) && p.getPayerName().equalsIgnoreCase(name.trim())).findFirst();
    }
}
