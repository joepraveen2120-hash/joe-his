package com.joe.his.controller;

import com.joe.his.entity.radiology.RadiologyProcedure;
import com.joe.his.repository.RadiologyProcedureRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/radiology/procedures")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class RadiologyProcedureController {

    private static final String CREATE = "@perm.has('MASTERS_CREATE')";
    private static final String EDIT = "@perm.has('MASTERS_EDIT')";

    private final RadiologyProcedureRepository repo;

    /** All active procedures (for dropdowns) */
    @GetMapping
    public List<RadiologyProcedure> getAll(
            @RequestParam(required = false) String modality,
            @RequestParam(required = false, defaultValue = "false") boolean includeInactive) {

        if (modality != null && !modality.isBlank()) {
            return repo.findByModalityIgnoreCaseAndStatusOrderByProcedureNameAsc(
                    modality, RadiologyProcedure.Status.ACTIVE);
        }
        return includeInactive
                ? repo.findAllByOrderByModalityAscProcedureNameAsc()
                : repo.findByStatusOrderByModalityAscProcedureNameAsc(RadiologyProcedure.Status.ACTIVE);
    }

    @GetMapping("/{id}")
    public ResponseEntity<?> getById(@PathVariable Long id) {
        return repo.findById(id).map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @PreAuthorize(CREATE)
    public ResponseEntity<?> create(@RequestBody Map<String, Object> body) {
        String code = str(body, "procedureCode");
        if (code == null || code.isBlank()) return ResponseEntity.badRequest().body("procedureCode required");
        if (repo.existsByProcedureCode(code)) return ResponseEntity.badRequest().body("Procedure code already exists");

        RadiologyProcedure p = new RadiologyProcedure();
        applyFields(p, body);
        return ResponseEntity.ok(repo.save(p));
    }

    @PutMapping("/{id}")
    @PreAuthorize(EDIT)
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        return repo.findById(id).map(p -> {
            applyFields(p, body);
            return ResponseEntity.ok(repo.save(p));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@perm.has('MASTERS_DELETE')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (!repo.existsById(id)) return ResponseEntity.notFound().build();
        repo.deleteById(id);
        return ResponseEntity.ok(Map.of("deleted", id));
    }

    @PostMapping("/seed")
    @PreAuthorize(CREATE)
    public ResponseEntity<?> seed() {
        if (repo.count() > 0) return ResponseEntity.badRequest().body("Master already has data. Use update instead.");
        seedData().forEach(repo::save);
        return ResponseEntity.ok(Map.of("seeded", repo.count()));
    }

    // ── helpers ──────────────────────────────────────────────────────────────

    private void applyFields(RadiologyProcedure p, Map<String, Object> b) {
        if (b.containsKey("procedureCode"))       p.setProcedureCode(str(b, "procedureCode"));
        if (b.containsKey("procedureName"))       p.setProcedureName(str(b, "procedureName"));
        if (b.containsKey("modality"))            p.setModality(str(b, "modality"));
        if (b.containsKey("bodyPart"))            p.setBodyPart(str(b, "bodyPart"));
        if (b.containsKey("category"))            p.setCategory(str(b, "category"));
        if (b.containsKey("department"))          p.setDepartment(str(b, "department"));
        if (b.containsKey("laterality"))          p.setLaterality(str(b, "laterality"));
        if (b.containsKey("viewCount"))           p.setViewCount(intVal(b, "viewCount"));
        if (b.containsKey("contrastRequired"))    p.setContrastRequired(boolVal(b, "contrastRequired"));
        if (b.containsKey("preparationRequired")) p.setPreparationRequired(str(b, "preparationRequired"));
        if (b.containsKey("radiologistRequired")) p.setRadiologistRequired(boolVal(b, "radiologistRequired"));
        if (b.containsKey("technologistRequired"))p.setTechnologistRequired(boolVal(b, "technologistRequired"));
        if (b.containsKey("durationMinutes"))     p.setDurationMinutes(intVal(b, "durationMinutes"));
        if (b.containsKey("chargeAmount"))        p.setChargeAmount(b.get("chargeAmount") != null ? new BigDecimal(b.get("chargeAmount").toString()) : null);
        if (b.containsKey("cptCode"))             p.setCptCode(str(b, "cptCode"));
        if (b.containsKey("status") && b.get("status") != null) {
            try { p.setStatus(RadiologyProcedure.Status.valueOf(b.get("status").toString())); }
            catch (IllegalArgumentException ignored) {}
        }
    }

    private String  str(Map<String, Object> b, String k)  { return b.get(k) != null ? b.get(k).toString() : null; }
    private Integer intVal(Map<String, Object> b, String k){ return b.get(k) != null ? Integer.valueOf(b.get(k).toString()) : null; }
    private Boolean boolVal(Map<String, Object> b, String k){ return b.get(k) != null ? Boolean.valueOf(b.get(k).toString()) : null; }

    private List<RadiologyProcedure> seedData() {
        return List.of(
            proc("XR-001","Chest X-Ray (PA)","X-Ray","Chest","Diagnostic","Radiology","NA",1,false,null,10,350.0,"71046"),
            proc("XR-002","Chest X-Ray (AP)","X-Ray","Chest","Diagnostic","Radiology","NA",1,false,null,10,300.0,"71045"),
            proc("XR-003","Chest X-Ray (Lateral)","X-Ray","Chest","Diagnostic","Radiology","NA",1,false,null,10,300.0,"71047"),
            proc("XR-004","Abdomen X-Ray (Erect & Supine)","X-Ray","Abdomen","Diagnostic","Radiology","NA",2,false,null,15,400.0,"74019"),
            proc("XR-005","Skull X-Ray (AP & Lateral)","X-Ray","Skull","Diagnostic","Radiology","NA",2,false,null,15,450.0,"70250"),
            proc("XR-006","Cervical Spine X-Ray","X-Ray","Spine","Diagnostic","Radiology","NA",2,false,null,15,500.0,"72040"),
            proc("XR-007","Lumbar Spine X-Ray","X-Ray","Spine","Diagnostic","Radiology","NA",2,false,null,15,500.0,"72100"),
            proc("XR-008","Pelvis X-Ray","X-Ray","Pelvis","Diagnostic","Radiology","NA",1,false,null,10,400.0,"72170"),
            proc("XR-009","Hand / Wrist X-Ray","X-Ray","Hand","Diagnostic","Radiology","BILATERAL",2,false,null,10,350.0,"73100"),
            proc("XR-010","Foot / Ankle X-Ray","X-Ray","Foot","Diagnostic","Radiology","BILATERAL",2,false,null,10,350.0,"73620"),
            proc("XR-011","Knee X-Ray","X-Ray","Knee","Diagnostic","Radiology","BILATERAL",2,false,null,10,400.0,"73560"),
            proc("XR-012","Shoulder X-Ray","X-Ray","Shoulder","Diagnostic","Radiology","BILATERAL",2,false,null,10,400.0,"73030"),

            proc("CT-001","CT Brain (Plain)","CT Scan","Brain","Diagnostic","Radiology","NA",null,false,null,20,1800.0,"70450"),
            proc("CT-002","CT Brain (Contrast)","CT Scan","Brain","Diagnostic","Radiology","NA",null,true,"IV contrast, allergy check required",25,2500.0,"70460"),
            proc("CT-003","CT Chest","CT Scan","Chest","Diagnostic","Radiology","NA",null,false,null,20,2000.0,"71250"),
            proc("CT-004","CT Abdomen & Pelvis","CT Scan","Abdomen","Diagnostic","Radiology","NA",null,true,"Fasting 4 hrs. IV contrast required",30,3000.0,"74177"),
            proc("CT-005","CT KUB","CT Scan","Abdomen","Diagnostic","Radiology","NA",null,false,"Adequate hydration",20,2200.0,"74190"),
            proc("CT-006","CT Angiography (Coronary)","CT Scan","Heart","Diagnostic","Cardiology","NA",null,true,"Beta-blocker protocol. HR <65 bpm",45,6000.0,"75574"),
            proc("CT-007","CT Pulmonary Angiography","CT Scan","Chest","Diagnostic","Radiology","NA",null,true,"IV contrast, renal function check",25,3500.0,"71275"),
            proc("CT-008","CT Sinus","CT Scan","Sinuses","Diagnostic","Radiology","NA",null,false,null,20,1800.0,"70486"),

            proc("MR-001","MRI Brain (Plain)","MRI","Brain","Diagnostic","Radiology","NA",null,false,"Remove metal implants",40,3500.0,"70553"),
            proc("MR-002","MRI Brain (Contrast)","MRI","Brain","Diagnostic","Radiology","NA",null,true,"Gadolinium contrast. Renal check",50,4500.0,"70553"),
            proc("MR-003","MRI Spine (Cervical)","MRI","Spine","Diagnostic","Radiology","NA",null,false,"Remove metal implants",45,4000.0,"72141"),
            proc("MR-004","MRI Spine (Lumbar)","MRI","Spine","Diagnostic","Radiology","NA",null,false,"Remove metal implants",45,4000.0,"72148"),
            proc("MR-005","MRI Knee","MRI","Knee","Diagnostic","Radiology","BILATERAL",null,false,"Remove metal implants",40,3500.0,"73721"),
            proc("MR-006","MRI Shoulder","MRI","Shoulder","Diagnostic","Radiology","BILATERAL",null,false,"Remove metal implants",40,3500.0,"73221"),
            proc("MR-007","MRI Abdomen","MRI","Abdomen","Diagnostic","Radiology","NA",null,false,"Fasting 4 hrs",50,5000.0,"74183"),
            proc("MR-008","MRI Cardiac","MRI","Heart","Diagnostic","Cardiology","NA",null,false,"ECG gating required",60,6000.0,"75557"),

            proc("US-001","USG Abdomen","Ultrasound","Abdomen","Diagnostic","Radiology","NA",null,false,"Fasting 6 hrs",20,800.0,"76700"),
            proc("US-002","USG Pelvis","Ultrasound","Pelvis","Diagnostic","Radiology","NA",null,false,"Full bladder",20,800.0,"76856"),
            proc("US-003","USG Obstetrics","Ultrasound","Uterus","Diagnostic","Radiology","NA",null,false,"Full bladder (1st trimester)",30,900.0,"76805"),
            proc("US-004","USG Thyroid","Ultrasound","Thyroid","Diagnostic","Radiology","NA",null,false,null,15,700.0,"76536"),
            proc("US-005","USG Breast","Ultrasound","Breast","Diagnostic","Radiology","BILATERAL",null,false,null,20,800.0,"76645"),
            proc("US-006","USG Doppler (Venous)","Ultrasound","Lower Limb","Diagnostic","Radiology","BILATERAL",null,false,null,30,1200.0,"93971"),
            proc("US-007","Echocardiography (2D Echo)","Ultrasound","Heart","Diagnostic","Cardiology","NA",null,false,null,30,1500.0,"93306"),

            proc("MG-001","Screening Mammography (Bilateral)","Mammography","Breast","Screening","Radiology","BILATERAL",4,false,"Annual screening 40+ yrs",20,1200.0,"77067"),
            proc("MG-002","Diagnostic Mammography","Mammography","Breast","Diagnostic","Radiology","BILATERAL",4,false,null,25,1500.0,"77066"),

            proc("DX-001","Bone Density (Spine & Hip)","DEXA Scan","Spine/Hip","Diagnostic","Radiology","NA",null,false,"No calcium supplements 24 hrs prior",20,1000.0,"77080"),

            proc("FL-001","Barium Swallow","Fluoroscopy","Oesophagus","Diagnostic","Radiology","NA",null,false,"Fasting 6 hrs",30,1200.0,"74220"),
            proc("FL-002","Barium Enema","Fluoroscopy","Colon","Diagnostic","Radiology","NA",null,false,"Bowel prep required",45,1500.0,"74270"),

            proc("NM-001","Bone Scan","Nuclear Medicine","Skeleton","Diagnostic","Radiology","NA",null,false,"Hydration. 3 hr wait post-injection",90,4000.0,"78300"),
            proc("NM-002","Thyroid Scan","Nuclear Medicine","Thyroid","Diagnostic","Radiology","NA",null,false,"Stop thyroid meds 4 wks prior",30,3000.0,"78012"),

            proc("PT-001","PET-CT (Whole Body)","PET-CT","Whole Body","Oncology","Radiology","NA",null,false,"Fasting 6 hrs. Blood glucose <200",90,15000.0,"78816")
        );
    }

    private RadiologyProcedure proc(String code, String name, String modality, String bodyPart,
            String category, String dept, String laterality, Integer views,
            boolean contrast, String prep, int duration, double charge, String cpt) {
        RadiologyProcedure p = new RadiologyProcedure();
        p.setProcedureCode(code);
        p.setProcedureName(name);
        p.setModality(modality);
        p.setBodyPart(bodyPart);
        p.setCategory(category);
        p.setDepartment(dept);
        p.setLaterality(laterality);
        p.setViewCount(views);
        p.setContrastRequired(contrast);
        p.setPreparationRequired(prep);
        p.setDurationMinutes(duration);
        p.setChargeAmount(BigDecimal.valueOf(charge));
        p.setCptCode(cpt);
        p.setRadiologistRequired(true);
        p.setTechnologistRequired(true);
        p.setStatus(RadiologyProcedure.Status.ACTIVE);
        return p;
    }
}
