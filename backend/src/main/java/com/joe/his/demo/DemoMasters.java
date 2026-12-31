package com.joe.his.demo;

import java.util.regex.Pattern;
import com.joe.his.service.RecordNumbers;
import com.fasterxml.jackson.databind.JsonNode;
import com.joe.his.controller.MedicineController;
import com.joe.his.controller.RadiologyProcedureController;
import com.joe.his.entity.inventory.InventoryCategory;
import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.entity.inventory.Vendor;
import com.joe.his.entity.master.*;
import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.RadiologyProcedureRepository;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.LocalTime;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

/** Departments, doctors, wards, price lists, payers, logins and stores. A master that already exists by code is kept as it is. */
@Component
@RequiredArgsConstructor
class DemoMasters {

    static final String EMAIL_DOMAIN = "@demo-hospital.example";

    /** Injections and infusions the case histories use that are not in the medicine list of the app: name, strength, category, cost, price. */
    private static final Object[][] EXTRA_DRUGS = {
            {"MEROPENEM1", "Meropenem", "1g", "Antibiotic", 620, 850}, {"PIPTAZ", "Piperacillin-Tazobactam", "4.5g", "Antibiotic", 310, 430},
            {"AMPICILLIN", "Ampicillin", "500mg", "Antibiotic", 22, 38}, {"GENTAMICIN", "Gentamicin", "80mg/2ml", "Antibiotic", 12, 21},
            {"CAFFEINE", "Caffeine citrate", "20mg/ml", "Neonatal", 260, 345}, {"VITKINJ", "Vitamin K", "1mg/0.5ml", "Vitamin", 18, 32},
            {"FILGRASTIM", "Filgrastim", "300mcg", "Oncology", 780, 1050}};

    private static final Pattern LATER_SERVICES = Pattern.compile("Emergency Consultation|.*\\(1 unit\\)");

    private final DemoStore store;
    private final EntityManager em;
    private final RecordNumbers numbers;
    private final MedicineController medicines;
    private final MedicineRepository medicineRepo;
    private final RadiologyProcedureController radiology;
    private final RadiologyProcedureRepository radiologyRepo;

    void create(DemoRun run, String passwordHash) {
        JsonNode m = run.masters;
        for (JsonNode d : m.get("departments"))
            keep(run, "dept", d.get(0).asText(), Department.class, "code", () -> store.save(new Department(),
                    "code", d.get(0).asText(), "name", d.get(1).asText(), "description", d.get(2).asText(), "status", "ACTIVE").getId());
        doctors(run, m.get("doctors"));
        users(run, m, passwordHash);
        wards(run, m.get("wards"));
        services(run, m);
        payers(run, m);
        pharmacy(run);
        if (radiologyRepo.count() == 0) radiology.seed();
        stores(run, m);
        em.flush();
        em.clear();
    }

    /** A demo hospital that was made by an earlier version: where its records are, and the services that a newer module needs. */
    void find(DemoRun run) {
        for (String[] kind : new String[][] {{"dept", "Department", "code"}, {"user", "AppUser", "username"}, {"ward", "Ward", "wardCode"}, {"service", "Service", "serviceName"}, {"doctor", "Doctor", "lastName"}})
            for (Object[] found : em.createQuery("SELECT x." + kind[2] + ", x.id FROM " + kind[1] + " x ORDER BY x.id DESC", Object[].class).getResultList())
                if (found[0] != null) run.remember(kind[0], (String) found[0], (Long) found[1]);
        medicineRepo.findAll().forEach(d -> remember(run, d));
        for (RecordNumbers.Kind kind : List.of(RecordNumbers.Kind.LAB_ORDER, RecordNumbers.Kind.RADIOLOGY_ORDER)) run.continueAfter(kind == RecordNumbers.Kind.LAB_ORDER ? "LAB" : "RAD", numbers.highest(kind));
        run.continueAfter("SRV", em.createQuery("SELECT COUNT(s) FROM Service s", Long.class).getSingleResult() + 100);
        for (JsonNode s : run.masters.get("services"))
            if (LATER_SERVICES.matcher(s.get(0).asText()).matches()) service(run, "SRV", s.get(0).asText(), s.get(1).asText(), s.get(2).asText(), s.get(3).asInt());
        em.flush();
    }

    private void keep(DemoRun run, String kind, String key, Class<?> type, String codeField, Supplier<Long> create) {
        Long existing = store.idBy(type, codeField, key);
        run.remember(kind, key, existing != null ? existing : create.get());
    }

    // ── People ────────────────────────────────────────────────────────────────

    private void doctors(DemoRun run, JsonNode doctors) {
        for (JsonNode d : doctors) {
            String first = d.get(1).asText(), last = d.get(2).asText();
            int n = run.next("doctor");
            Doctor doctor = store.save(new Doctor(), "doctorId", String.format("DOC%05d", n), "firstName", first, "lastName", last, "gender", d.get(3).asText(),
                    "dob", run.now.toLocalDate().minusYears(run.between(34, 58)).minusDays(run.between(0, 300)),
                    "qualification", d.get(4).asText(), "specialization", d.get(5).asText(), "department", store.ref(Department.class, run.id("dept", d.get(0).asText())),
                    "licenseNumber", "KMC-" + (40000 + n * 317), "mobile", String.format("90000%05d", 10000 + n), "email", email(first, last),
                    "consultationFee", new BigDecimal(d.get(6).asInt()), "joiningDate", run.now.toLocalDate().minusYears(run.between(1, 12)), "status", "ACTIVE");
            run.remember("doctor", last, doctor.getId());
            for (String day : List.of("MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"))
                store.save(new DoctorSchedule(), "doctor", doctor, "dayOfWeek", day, "startTime", LocalTime.of(9, 0),
                        "endTime", LocalTime.of("SUN".equals(day) ? 13 : 20, 0), "slotDurationMinutes", 15, "maxPatients", 1, "status", "ACTIVE");
        }
    }

    private void users(DemoRun run, JsonNode m, String passwordHash) {
        Set<String> staffNames = new HashSet<>();
        for (JsonNode u : m.get("staff")) {
            String username = u.get(0).asText(), role = u.get(3).asText();
            staffNames.add(u.get(1).asText() + " " + u.get(2).asText());
            JsonNode permissions = m.get("permissions").path(username).isArray() ? m.get("permissions").get(username) : m.get("permissions").get(role);
            user(run, username, u.get(1).asText(), u.get(2).asText(), role, u.get(4).isNull() ? null : u.get(4).asText(), permissions, passwordHash, null);
        }
        for (JsonNode d : m.get("doctors"))
            if (!staffNames.contains(d.get(1).asText() + " " + d.get(2).asText()))
                user(run, DemoRun.login(d.get(2).asText()), d.get(1).asText(), d.get(2).asText(), "DOCTOR", d.get(0).asText(),
                        m.get("permissions").get("DOCTOR"), passwordHash, d);
    }

    private void user(DemoRun run, String username, String first, String last, String role, String dept, JsonNode permissions, String passwordHash, JsonNode doctor) {
        Set<String> granted = new HashSet<>();
        permissions.forEach(p -> granted.add(p.asText()));
        keep(run, "user", username, AppUser.class, "username", () -> store.save(new AppUser(), "username", username, "password", passwordHash,
                "firstName", first, "lastName", last, "role", AppUser.Role.valueOf(role), "department", dept == null ? null : store.ref(Department.class, run.id("dept", dept)),
                "email", email(first, last), "permissions", granted, "status", "ACTIVE",
                "specialization", doctor == null ? null : doctor.get(5).asText(), "consultationFee", doctor == null ? null : new BigDecimal(doctor.get(6).asInt())).getId());
    }

    private static String email(String first, String last) { return (first + "." + last).toLowerCase() + EMAIL_DOMAIN; }

    // ── Places and prices ─────────────────────────────────────────────────────

    private void wards(DemoRun run, JsonNode wards) {
        for (JsonNode w : wards) {
            String code = w.get("code").asText();
            keep(run, "ward", code, Ward.class, "wardCode", () -> {
                Ward ward = store.save(new Ward(), "wardCode", code, "wardName", w.get("name").asText(), "wardType", w.get("type").asText(),
                        "floor", w.get("floor").asText(), "capacity", w.get("beds").asInt(), "status", "ACTIVE");
                for (int i = 1; i <= w.get("beds").asInt(); i++)
                    store.save(new Bed(), "bedNumber", code + "-" + String.format("%02d", i), "ward", ward, "roomNumber", code + ((i + 1) / 2),
                            "bedType", w.get("bedType").asText(), "chargePerDay", new BigDecimal(w.get("rate").asInt()), "status", "AVAILABLE");
                return ward.getId();
            });
        }
    }

    private void services(DemoRun run, JsonNode m) {
        for (JsonNode s : m.get("services"))
            service(run, "SRV", s.get(0).asText(), s.get(1).asText(), s.get(2).isNull() ? null : s.get(2).asText(), s.get(3).asInt());
        for (Map.Entry<String, JsonNode> test : m.get("labTests").properties())
            service(run, "LABT", test.getKey(), "Investigation", "PATH", test.getValue().get(4).asInt());
    }

    private void service(DemoRun run, String prefix, String name, String category, String dept, int price) {
        keep(run, "service", name, com.joe.his.entity.master.Service.class, "serviceName", () -> store.save(new com.joe.his.entity.master.Service(),
                "serviceCode", String.format("%s-%03d", prefix, run.next(prefix)), "serviceName", name, "serviceCategory", category,
                "department", dept == null ? null : store.ref(Department.class, run.id("dept", dept)),
                "costPrice", new BigDecimal(price * 6 / 10), "sellingPrice", new BigDecimal(price), "taxPercent", BigDecimal.ZERO, "status", "ACTIVE").getId());
    }

    private void payers(DemoRun run, JsonNode m) {
        int n = 0;
        for (JsonNode p : m.get("payers")) {
            String phone = String.format("90000%05d", 20000 + ++n);
            keep(run, "payer", p.get("code").asText(), Payer.class, "payerCode", () -> store.save(new Payer(), "payerCode", p.get("code").asText(),
                    "payerName", p.get("name").asText(), "payerType", p.get("type").asText(), "contactPerson", p.path("contact").asText(null),
                    "contactPhone", p.has("contact") ? phone : null, "discountPercent", p.path("discount").asDouble(0),
                    "creditLimit", p.path("credit").asDouble(0), "status", "ACTIVE").getId());
        }
        for (JsonNode p : m.get("plans"))
            keep(run, "plan", p.get(0).asText(), InsurancePlan.class, "planCode", () -> store.save(new InsurancePlan(), "planCode", p.get(0).asText(),
                    "planName", p.get(1).asText(), "payer", store.ref(Payer.class, run.id("payer", p.get(2).asText())), "coverageType", p.get(3).asText(),
                    "annualLimit", new BigDecimal(p.get(4).asInt()), "ipdLimit", new BigDecimal(p.get(4).asInt()),
                    "copayPercent", p.get(5).asDouble(), "coveragePercent", 100 - p.get(5).asDouble(), "status", "ACTIVE").getId());
    }

    // ── Pharmacy and stores ───────────────────────────────────────────────────

    private void pharmacy(DemoRun run) {
        medicines.seed();
        for (Object[] d : EXTRA_DRUGS)
            if (!medicineRepo.existsByMedicineCode((String) d[0]))
                store.save(new Medicine(), "medicineCode", d[0], "medicineName", d[1], "genericName", d[1], "strength", d[2], "category", d[3],
                        "dosageForm", "Injection", "manufacturer", "Neon Laboratories", "unitPrice", new BigDecimal(d[4].toString()),
                        "sellingPrice", new BigDecimal(d[5].toString()), "reorderLevel", 20, "location", "Rack I-1", "status", "ACTIVE");
        em.flush();
        medicines.patchDetails();
        medicines.patchBatchExpiry();
        for (Medicine d : medicineRepo.findAll()) {
            d.setStock(run.between(12, 60) * 25);
            remember(run, d);
        }
    }

    private static void remember(DemoRun run, Medicine d) {
        DemoRun.Drug drug = new DemoRun.Drug(d.getId(), d.getMedicineName(), d.getStrength(), d.getDosageForm());
        run.drugs.put(d.getMedicineCode(), drug);
        run.drugs.putIfAbsent(d.getMedicineName(), drug);
    }

    private void stores(DemoRun run, JsonNode m) {
        int n = 0;
        for (JsonNode v : m.get("vendors")) {
            String phone = String.format("90000%05d", 30000 + ++n);
            keep(run, "vendor", v.get(0).asText(), Vendor.class, "vendorCode", () -> store.save(new Vendor(), "vendorCode", v.get(0).asText(), "vendorName", v.get(1).asText(),
                    "contactPerson", v.get(2).asText(), "phoneNumber", phone, "paymentTerms", v.get(3).asText(), "status", "ACTIVE").getId());
        }
        for (JsonNode c : m.get("categories"))
            keep(run, "category", c.get(0).asText(), InventoryCategory.class, "categoryCode", () -> store.save(new InventoryCategory(), "categoryCode", c.get(0).asText(),
                    "categoryName", c.get(1).asText(), "description", c.get(2).asText(), "status", "ACTIVE").getId());
        for (JsonNode i : m.get("items"))
            keep(run, "item", i.get(0).asText(), InventoryItem.class, "itemCode", () -> store.save(new InventoryItem(), "itemCode", i.get(0).asText(), "itemName", i.get(1).asText(),
                    "category", i.get(2).asText(), "unitOfMeasure", i.get(3).asText(), "currentStock", i.get(4).asInt(), "reorderLevel", i.get(5).asInt(),
                    "minimumStock", i.get(5).asInt() / 2, "maximumStock", i.get(5).asInt() * 5, "gstPercentage", new BigDecimal(12),
                    "storageLocation", "Main Store", "status", "ACTIVE").getId());
    }
}
