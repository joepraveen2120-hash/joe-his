package com.joe.his.controller;

import com.joe.his.entity.inventory.InventoryItem;
import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.repository.MedicineRepository;
import com.joe.his.repository.inventory.InventoryItemRepository;
import com.joe.his.service.Stock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/medicines")
@RequiredArgsConstructor
@PreAuthorize("@perm.has('PHARMACY_VIEW', 'MASTERS_VIEW')")
public class MedicineController {

    private static final String ADMIN = "@perm.isAdmin()";

    private final MedicineRepository medicineRepo;
    private final InventoryItemRepository inventoryItemRepo;
    private final Stock stock;

    @GetMapping
    public List<Medicine> getAll() { return medicineRepo.findAll(); }

    @GetMapping("/active")
    @PreAuthorize("@perm.has('PHARMACY_VIEW', 'MASTERS_VIEW', 'OPD_VIEW', 'EMERGENCY_EDIT')")
    public List<Medicine> getActive() { return medicineRepo.findByStatusOrderById("ACTIVE"); }

    /** Without a stock the medicine starts with the one in the inventory, or with 0. */
    @PostMapping
    @PreAuthorize("@perm.has('PHARMACY_CREATE', 'MASTERS_CREATE')")
    @Transactional
    public ResponseEntity<?> create(@RequestBody Medicine medicine) {
        medicine.setMedicineCode(Stock.code(medicine.getMedicineCode()));
        if (medicine.getMedicineCode().isEmpty())
            return ResponseEntity.badRequest().body("Medicine code is required");
        stock.lock(List.of(medicine.getMedicineCode()));
        if (medicineRepo.existsByMedicineCode(medicine.getMedicineCode()))
            return ResponseEntity.badRequest().body("Medicine code already exists");
        String problem = stock.start(medicine);
        if (problem != null) return ResponseEntity.badRequest().body(problem);
        if (medicine.getStock() == null) medicine.setStock(0);
        return ResponseEntity.ok(medicineRepo.save(medicine));
    }

    /** @param stockSeen the stock the user's screen showed; if they left it as it was, what changed since then is kept */
    @PutMapping("/{id}")
    @PreAuthorize("@perm.has('PHARMACY_EDIT', 'MASTERS_EDIT')")
    @Transactional
    public ResponseEntity<?> update(@PathVariable Long id, @RequestParam(required = false) Integer stockSeen, @RequestBody Medicine updated) {
        return medicineRepo.findById(id).map(m -> {
            Integer typed = updated.getStock();
            if (typed == null || typed.equals(stockSeen)) stock.lock(m);
            else stock.set(m, typed);
            m.setMedicineName(updated.getMedicineName());
            m.setGenericName(updated.getGenericName());
            m.setCategory(updated.getCategory());
            m.setStrength(updated.getStrength());
            m.setDosageForm(updated.getDosageForm());
            m.setManufacturer(updated.getManufacturer());
            m.setBatchNumber(updated.getBatchNumber());
            m.setExpiryDate(updated.getExpiryDate());
            m.setReorderLevel(updated.getReorderLevel());
            m.setUnitPrice(updated.getUnitPrice());
            m.setSellingPrice(updated.getSellingPrice());
            m.setLocation(updated.getLocation());
            m.setStatus(updated.getStatus());
            return ResponseEntity.ok(medicineRepo.save(m));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@perm.has('PHARMACY_DELETE', 'MASTERS_DELETE')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (!medicineRepo.existsById(id)) return ResponseEntity.notFound().build();
        medicineRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("deleted", id));
    }

    private void applyMedicineToItem(Medicine m, InventoryItem item) {
        item.setItemName(m.getMedicineName());
        item.setGenericName(m.getGenericName());
        item.setCategory("Medicine");
        item.setSubCategory(m.getCategory());
        item.setUnitOfMeasure(m.getDosageForm() != null ? m.getDosageForm() : "Unit");
        item.setManufacturer(m.getManufacturer());
        item.setStorageLocation(m.getLocation());
        item.setReorderLevel(m.getReorderLevel() != null ? m.getReorderLevel() : 10);
        item.setMinimumStock(5);
    }

    /**
     * Sync all Pharmacy medicines → Inventory Item Master.
     * Creates a new InventoryItem for each Medicine whose code doesn't exist yet.
     * Updates currentStock on existing items to match Medicine.stock.
     */
    @PostMapping("/sync-to-inventory")
    @PreAuthorize("@perm.has('PHARMACY_EDIT', 'MASTERS_EDIT')")
    @Transactional
    public ResponseEntity<?> syncToInventory() {
        stock.lock(medicineRepo.findAllCodes());
        List<Medicine> medicines = medicineRepo.findAll();
        int created = 0, updated = 0;
        for (Medicine m : medicines) {
            var existing = inventoryItemRepo.findByItemCode(m.getMedicineCode());
            if (existing.isEmpty()) {
                InventoryItem item = new InventoryItem();
                applyMedicineToItem(m, item);
                item.setItemCode(m.getMedicineCode());
                item.setCurrentStock(m.getStock() != null ? m.getStock() : 0);
                item.setStatus("ACTIVE");
                inventoryItemRepo.save(item);
                created++;
            } else {
                InventoryItem item = existing.get();
                applyMedicineToItem(m, item);
                item.setCurrentStock(m.getStock() != null ? m.getStock() : 0);
                inventoryItemRepo.save(item);
                updated++;
            }
        }
        return ResponseEntity.ok(Map.of("created", created, "updated", updated, "total", medicines.size()));
    }

    /** Seed common drugs — skips any code that already exists. */
    @PostMapping("/seed")
    @PreAuthorize(ADMIN)
    @Transactional
    public ResponseEntity<?> seed() {
        // code, name, generic, category, strength, form
        Object[][] drugs = {
            // Analgesics & Antipyretics
            {"PCM500","Paracetamol","Paracetamol","Analgesic","500mg","Tablet"},
            {"PCM1G","Paracetamol 1g","Paracetamol","Analgesic","1g","Tablet"},
            {"PCM125S","Paracetamol Syrup","Paracetamol","Analgesic","125mg/5ml","Syrup"},
            {"IBU200","Ibuprofen 200","Ibuprofen","Analgesic","200mg","Tablet"},
            {"IBU400","Ibuprofen 400","Ibuprofen","Analgesic","400mg","Tablet"},
            {"IBU600","Ibuprofen 600","Ibuprofen","Analgesic","600mg","Tablet"},
            {"DICLO50","Diclofenac 50","Diclofenac Sodium","Analgesic","50mg","Tablet"},
            {"DICLO75I","Diclofenac Inj","Diclofenac Sodium","Analgesic","75mg/3ml","Injection"},
            {"NAPROX","Naproxen 500","Naproxen","Analgesic","500mg","Tablet"},
            {"ASPIRIN","Aspirin 75","Aspirin","Analgesic","75mg","Tablet"},
            {"ASP300","Aspirin 300","Aspirin","Analgesic","300mg","Tablet"},
            {"TRAMADOL","Tramadol 50","Tramadol","Analgesic","50mg","Capsule"},
            {"MORPH10","Morphine 10","Morphine","Analgesic","10mg","Tablet"},
            {"CODEIN","Codeine 30","Codeine Phosphate","Analgesic","30mg","Tablet"},
            {"MEFENAMIC","Mefenamic Acid","Mefenamic Acid","Analgesic","500mg","Capsule"},
            {"KETOROLAC","Ketorolac 30","Ketorolac","Analgesic","30mg/ml","Injection"},
            {"ETORICOXIB","Etoricoxib 90","Etoricoxib","Analgesic","90mg","Tablet"},
            // Antibiotics
            {"AMOX250","Amoxicillin 250","Amoxicillin","Antibiotic","250mg","Capsule"},
            {"AMOX500","Amoxicillin 500","Amoxicillin","Antibiotic","500mg","Capsule"},
            {"AMOXCLAV","Amoxicillin-Clavulanate","Amoxicillin + Clavulanic Acid","Antibiotic","625mg","Tablet"},
            {"AZITHRO","Azithromycin 500","Azithromycin","Antibiotic","500mg","Tablet"},
            {"AZITHRO250","Azithromycin 250","Azithromycin","Antibiotic","250mg","Tablet"},
            {"CIPROFLOX","Ciprofloxacin 500","Ciprofloxacin","Antibiotic","500mg","Tablet"},
            {"CIPRO250","Ciprofloxacin 250","Ciprofloxacin","Antibiotic","250mg","Tablet"},
            {"DOXY100","Doxycycline 100","Doxycycline","Antibiotic","100mg","Capsule"},
            {"METRO400","Metronidazole 400","Metronidazole","Antibiotic","400mg","Tablet"},
            {"METRO500I","Metronidazole Inj","Metronidazole","Antibiotic","500mg/100ml","Injection"},
            {"CEFIXIME","Cefixime 200","Cefixime","Antibiotic","200mg","Tablet"},
            {"CEFTRIAXONE","Ceftriaxone 1g","Ceftriaxone","Antibiotic","1g","Injection"},
            {"CEFPODOXIME","Cefpodoxime 200","Cefpodoxime","Antibiotic","200mg","Tablet"},
            {"CEFALEXIN","Cefalexin 500","Cefalexin","Antibiotic","500mg","Capsule"},
            {"CLINDAMYCIN","Clindamycin 300","Clindamycin","Antibiotic","300mg","Capsule"},
            {"CLARITHRO","Clarithromycin 500","Clarithromycin","Antibiotic","500mg","Tablet"},
            {"ERYTHRO","Erythromycin 500","Erythromycin","Antibiotic","500mg","Tablet"},
            {"LEVOFLOX","Levofloxacin 500","Levofloxacin","Antibiotic","500mg","Tablet"},
            {"MOXIFLOX","Moxifloxacin 400","Moxifloxacin","Antibiotic","400mg","Tablet"},
            {"LINEZOLID","Linezolid 600","Linezolid","Antibiotic","600mg","Tablet"},
            {"COTRIMOX","Co-trimoxazole","Sulfamethoxazole+Trimethoprim","Antibiotic","480mg","Tablet"},
            {"NITROFURANT","Nitrofurantoin 100","Nitrofurantoin","Antibiotic","100mg","Capsule"},
            // Antihypertensives
            {"AMLODIP5","Amlodipine 5","Amlodipine","Antihypertensive","5mg","Tablet"},
            {"AMLODIP10","Amlodipine 10","Amlodipine","Antihypertensive","10mg","Tablet"},
            {"ATENOLOL","Atenolol 50","Atenolol","Antihypertensive","50mg","Tablet"},
            {"METOPROLOL","Metoprolol 50","Metoprolol Succinate","Antihypertensive","50mg","Tablet"},
            {"ENALAPRIL","Enalapril 5","Enalapril","Antihypertensive","5mg","Tablet"},
            {"LISINOPRIL","Lisinopril 10","Lisinopril","Antihypertensive","10mg","Tablet"},
            {"RAMIPRIL","Ramipril 5","Ramipril","Antihypertensive","5mg","Tablet"},
            {"LOSARTAN","Losartan 50","Losartan","Antihypertensive","50mg","Tablet"},
            {"VALSARTAN","Valsartan 80","Valsartan","Antihypertensive","80mg","Tablet"},
            {"TELMISARTAN","Telmisartan 40","Telmisartan","Antihypertensive","40mg","Tablet"},
            {"HYDROCHLOR","Hydrochlorothiazide 25","Hydrochlorothiazide","Antihypertensive","25mg","Tablet"},
            {"FUROSEMIDE","Furosemide 40","Furosemide","Antihypertensive","40mg","Tablet"},
            {"SPIRONOL","Spironolactone 25","Spironolactone","Antihypertensive","25mg","Tablet"},
            {"NIFEDIPINE","Nifedipine 10","Nifedipine","Antihypertensive","10mg","Tablet"},
            {"CARVEDILOL","Carvedilol 6.25","Carvedilol","Antihypertensive","6.25mg","Tablet"},
            {"BISOPROLOL","Bisoprolol 5","Bisoprolol","Antihypertensive","5mg","Tablet"},
            {"PRAZOSIN","Prazosin 1","Prazosin","Antihypertensive","1mg","Tablet"},
            // Antidiabetics
            {"METFORMIN","Metformin 500","Metformin","Antidiabetic","500mg","Tablet"},
            {"METFORM1G","Metformin 1000","Metformin","Antidiabetic","1000mg","Tablet"},
            {"GLIBENCL","Glibenclamide 5","Glibenclamide","Antidiabetic","5mg","Tablet"},
            {"GLIMEPIRIDE","Glimepiride 2","Glimepiride","Antidiabetic","2mg","Tablet"},
            {"GLICLAZIDE","Gliclazide 80","Gliclazide","Antidiabetic","80mg","Tablet"},
            {"SITAGLIPTIN","Sitagliptin 100","Sitagliptin","Antidiabetic","100mg","Tablet"},
            {"EMPAGLIFLOZ","Empagliflozin 10","Empagliflozin","Antidiabetic","10mg","Tablet"},
            {"DAPAGLIFLOZ","Dapagliflozin 10","Dapagliflozin","Antidiabetic","10mg","Tablet"},
            {"INSULINR","Insulin Regular","Insulin Regular","Antidiabetic","100IU/ml","Injection"},
            {"INSULINNPH","Insulin NPH","Insulin NPH","Antidiabetic","100IU/ml","Injection"},
            {"INSULINGLAR","Insulin Glargine","Insulin Glargine","Antidiabetic","100IU/ml","Injection"},
            {"PIOGLITAZ","Pioglitazone 15","Pioglitazone","Antidiabetic","15mg","Tablet"},
            // Gastrointestinal
            {"OMEPRAZOLE","Omeprazole 20","Omeprazole","Gastrointestinal","20mg","Capsule"},
            {"OMEPRAZ40","Omeprazole 40","Omeprazole","Gastrointestinal","40mg","Capsule"},
            {"PANTOPRAZ","Pantoprazole 40","Pantoprazole","Gastrointestinal","40mg","Tablet"},
            {"RABEPRAZOLE","Rabeprazole 20","Rabeprazole","Gastrointestinal","20mg","Tablet"},
            {"ESOMEPRAZOLE","Esomeprazole 40","Esomeprazole","Gastrointestinal","40mg","Tablet"},
            {"RANITIDINE","Ranitidine 150","Ranitidine","Gastrointestinal","150mg","Tablet"},
            {"DOMPERIDONE","Domperidone 10","Domperidone","Gastrointestinal","10mg","Tablet"},
            {"METOCLOPRAM","Metoclopramide 10","Metoclopramide","Gastrointestinal","10mg","Tablet"},
            {"ONDANSETRON","Ondansetron 4","Ondansetron","Gastrointestinal","4mg","Tablet"},
            {"ONDANS8I","Ondansetron Inj","Ondansetron","Gastrointestinal","4mg/2ml","Injection"},
            {"LOPERAMIDE","Loperamide 2","Loperamide","Gastrointestinal","2mg","Capsule"},
            {"LACTULOSE","Lactulose","Lactulose","Gastrointestinal","10g/15ml","Syrup"},
            {"BISACODYL","Bisacodyl 5","Bisacodyl","Gastrointestinal","5mg","Tablet"},
            {"MESALAZINE","Mesalazine 400","Mesalazine","Gastrointestinal","400mg","Tablet"},
            {"SUCRALFATE","Sucralfate","Sucralfate","Gastrointestinal","1g","Tablet"},
            {"MAALOX","Antacid Suspension","Aluminium+Magnesium Hydroxide","Gastrointestinal","200mg/5ml","Suspension"},
            // Cardiovascular
            {"ATORVASTATIN","Atorvastatin 10","Atorvastatin","Cardiovascular","10mg","Tablet"},
            {"ATORVAST40","Atorvastatin 40","Atorvastatin","Cardiovascular","40mg","Tablet"},
            {"ROSUVASTATIN","Rosuvastatin 10","Rosuvastatin","Cardiovascular","10mg","Tablet"},
            {"SIMVASTATIN","Simvastatin 20","Simvastatin","Cardiovascular","20mg","Tablet"},
            {"DIGOXIN","Digoxin 0.25","Digoxin","Cardiovascular","0.25mg","Tablet"},
            {"WARFARIN","Warfarin 5","Warfarin","Cardiovascular","5mg","Tablet"},
            {"CLOPIDOGREL","Clopidogrel 75","Clopidogrel","Cardiovascular","75mg","Tablet"},
            {"RIVAROXABAN","Rivaroxaban 20","Rivaroxaban","Cardiovascular","20mg","Tablet"},
            {"APIXABAN","Apixaban 5","Apixaban","Cardiovascular","5mg","Tablet"},
            {"ENOXAPARIN","Enoxaparin 40","Enoxaparin","Cardiovascular","40mg/0.4ml","Injection"},
            {"HEPARIN","Heparin 5000","Heparin","Cardiovascular","5000IU/ml","Injection"},
            {"ISOSORBIDE","Isosorbide Dinitrate 5","Isosorbide Dinitrate","Cardiovascular","5mg","Tablet"},
            {"GTN","GTN Spray","Glyceryl Trinitrate","Cardiovascular","0.4mg/dose","Spray"},
            {"IVABRADINE","Ivabradine 5","Ivabradine","Cardiovascular","5mg","Tablet"},
            {"AMIODARONE","Amiodarone 200","Amiodarone","Cardiovascular","200mg","Tablet"},
            // Respiratory
            {"SALBUTAMOL","Salbutamol Inhaler","Salbutamol","Respiratory","100mcg/dose","Inhaler"},
            {"SALB2T","Salbutamol 2mg","Salbutamol","Respiratory","2mg","Tablet"},
            {"SALB4T","Salbutamol 4mg","Salbutamol","Respiratory","4mg","Tablet"},
            {"BUDESONIDE","Budesonide 200","Budesonide","Respiratory","200mcg/dose","Inhaler"},
            {"FLUTICASONE","Fluticasone 125","Fluticasone","Respiratory","125mcg/dose","Inhaler"},
            {"FORMOTEROL","Formoterol 12","Formoterol","Respiratory","12mcg/dose","Inhaler"},
            {"IPRATROPIUM","Ipratropium","Ipratropium Bromide","Respiratory","20mcg/dose","Inhaler"},
            {"TIOTROPIUM","Tiotropium 18","Tiotropium","Respiratory","18mcg/dose","Inhaler"},
            {"MONTELUKAST","Montelukast 10","Montelukast","Respiratory","10mg","Tablet"},
            {"THEOPHYLLINE","Theophylline 200","Theophylline","Respiratory","200mg","Tablet"},
            {"DEXTROMETH","Dextromethorphan","Dextromethorphan","Respiratory","15mg/5ml","Syrup"},
            {"BROMHEXINE","Bromhexine 8","Bromhexine","Respiratory","8mg","Tablet"},
            {"AMBROXOL","Ambroxol 30","Ambroxol","Respiratory","30mg","Tablet"},
            {"LEVOCETRIZINE","Levocetirizine 5","Levocetirizine","Antihistamine","5mg","Tablet"},
            {"CETIRIZINE","Cetirizine 10","Cetirizine","Antihistamine","10mg","Tablet"},
            {"LORATADINE","Loratadine 10","Loratadine","Antihistamine","10mg","Tablet"},
            {"FEXOFENADINE","Fexofenadine 120","Fexofenadine","Antihistamine","120mg","Tablet"},
            {"CHLORPHENAMINE","Chlorphenamine 4","Chlorphenamine","Antihistamine","4mg","Tablet"},
            {"PROMETHAZINE","Promethazine 25","Promethazine","Antihistamine","25mg","Tablet"},
            // Neurological / Psychotropic
            {"DIAZEPAM","Diazepam 5","Diazepam","Psychotropic","5mg","Tablet"},
            {"CLONAZEPAM","Clonazepam 0.5","Clonazepam","Psychotropic","0.5mg","Tablet"},
            {"ALPRAZOLAM","Alprazolam 0.25","Alprazolam","Psychotropic","0.25mg","Tablet"},
            {"SERTRALINE","Sertraline 50","Sertraline","Psychotropic","50mg","Tablet"},
            {"FLUOXETINE","Fluoxetine 20","Fluoxetine","Psychotropic","20mg","Capsule"},
            {"ESCITALOPRAM","Escitalopram 10","Escitalopram","Psychotropic","10mg","Tablet"},
            {"AMITRIPTYLINE","Amitriptyline 25","Amitriptyline","Psychotropic","25mg","Tablet"},
            {"RISPERIDONE","Risperidone 2","Risperidone","Psychotropic","2mg","Tablet"},
            {"QUETIAPINE","Quetiapine 100","Quetiapine","Psychotropic","100mg","Tablet"},
            {"HALOPERIDOL","Haloperidol 5","Haloperidol","Psychotropic","5mg","Tablet"},
            {"PHENOBARB","Phenobarbitone 30","Phenobarbitone","Psychotropic","30mg","Tablet"},
            {"VALPROATE","Sodium Valproate 200","Sodium Valproate","Psychotropic","200mg","Tablet"},
            {"CARBAMAZEPINE","Carbamazepine 200","Carbamazepine","Psychotropic","200mg","Tablet"},
            {"LEVETIRACETAM","Levetiracetam 500","Levetiracetam","Psychotropic","500mg","Tablet"},
            {"PREGABALIN","Pregabalin 75","Pregabalin","Psychotropic","75mg","Capsule"},
            {"GABAPENTIN","Gabapentin 300","Gabapentin","Psychotropic","300mg","Capsule"},
            {"METHYLDOPA","Methyldopa 250","Methyldopa","Psychotropic","250mg","Tablet"},
            // Vitamins & Supplements
            {"VITB1","Thiamine (B1)","Thiamine","Vitamin","100mg","Tablet"},
            {"VITB6","Pyridoxine (B6)","Pyridoxine","Vitamin","10mg","Tablet"},
            {"VITB12","Methylcobalamin","Cyanocobalamin","Vitamin","500mcg","Tablet"},
            {"VITBCOMPLEX","B-Complex","Vitamin B Complex","Vitamin","—","Tablet"},
            {"VITC","Ascorbic Acid 500","Ascorbic Acid","Vitamin","500mg","Tablet"},
            {"VITD3","Vitamin D3 60K","Cholecalciferol","Vitamin","60000IU","Capsule"},
            {"VITD3400","Vitamin D3 400","Cholecalciferol","Vitamin","400IU","Tablet"},
            {"FOLICACID","Folic Acid 5","Folic Acid","Vitamin","5mg","Tablet"},
            {"FERROUSSULPH","Ferrous Sulphate","Ferrous Sulphate","Supplement","200mg","Tablet"},
            {"FERROUSGLUC","Ferrous Gluconate","Ferrous Gluconate","Supplement","300mg","Tablet"},
            {"CALCIUM500","Calcium 500","Calcium Carbonate","Supplement","500mg","Tablet"},
            {"CALCIUMMAG","Calcium+Magnesium","Calcium + Magnesium","Supplement","500mg","Tablet"},
            {"ZINC","Zinc Sulphate","Zinc Sulphate","Supplement","20mg","Tablet"},
            {"OMEGAFISH","Omega-3","Omega-3 Fatty Acids","Supplement","1000mg","Capsule"},
            // Antifungals
            {"FLUCONAZOLE","Fluconazole 150","Fluconazole","Antifungal","150mg","Capsule"},
            {"ITRACONAZOLE","Itraconazole 100","Itraconazole","Antifungal","100mg","Capsule"},
            {"CLOTRIMAZOLE","Clotrimazole Cream","Clotrimazole","Antifungal","1%","Cream"},
            {"KETOCONAZOLE","Ketoconazole 200","Ketoconazole","Antifungal","200mg","Tablet"},
            {"NYSTATIN","Nystatin","Nystatin","Antifungal","100000IU","Tablet"},
            {"TERBINAFINE","Terbinafine 250","Terbinafine","Antifungal","250mg","Tablet"},
            {"MICONAZOLE","Miconazole Cream","Miconazole","Antifungal","2%","Cream"},
            // Antivirals
            {"ACYCLOVIR","Acyclovir 200","Acyclovir","Antiviral","200mg","Tablet"},
            {"ACYCLOV400","Acyclovir 400","Acyclovir","Antiviral","400mg","Tablet"},
            {"OSELTAMIVIR","Oseltamivir 75","Oseltamivir","Antiviral","75mg","Capsule"},
            {"VALACYCLOVIR","Valacyclovir 500","Valacyclovir","Antiviral","500mg","Tablet"},
            // Steroids
            {"PREDNISOLONE","Prednisolone 5","Prednisolone","Other","5mg","Tablet"},
            {"PRED20","Prednisolone 20","Prednisolone","Other","20mg","Tablet"},
            {"DEXAMETHASONE","Dexamethasone 0.5","Dexamethasone","Other","0.5mg","Tablet"},
            {"DEXA4I","Dexamethasone Inj","Dexamethasone","Other","4mg/ml","Injection"},
            {"HYDROCORTISONE","Hydrocortisone 100","Hydrocortisone","Other","100mg","Injection"},
            {"METHYLPRED","Methylprednisolone 4","Methylprednisolone","Other","4mg","Tablet"},
            {"BETAMETHASONE","Betamethasone Cream","Betamethasone","Other","0.1%","Cream"},
            // Ophthalmics & ENT
            {"CIPROEYEDROPS","Ciprofloxacin Eye","Ciprofloxacin","Other","0.3%","Drops"},
            {"TOBRAMYCIN","Tobramycin Eye","Tobramycin","Other","0.3%","Drops"},
            {"PREDEYEDROPS","Prednisolone Eye","Prednisolone","Other","1%","Drops"},
            {"TIMOLOL","Timolol Eye","Timolol","Other","0.5%","Drops"},
            {"XYLOMETA","Xylometazoline","Xylometazoline","Other","0.1%","Drops"},
            {"NASAL SALINE","Saline Nasal Spray","Sodium Chloride","Other","0.9%","Spray"},
            // Dermatology
            {"CALAMINE","Calamine Lotion","Calamine","Other","15%","Lotion"},
            {"PERMETHRIN","Permethrin Cream","Permethrin","Other","5%","Cream"},
            {"CLOBETASOL","Clobetasol Cream","Clobetasol Propionate","Other","0.05%","Cream"},
            {"BENZOYLPEROX","Benzoyl Peroxide","Benzoyl Peroxide","Other","5%","Gel"},
            {"MUPIROCIN","Mupirocin Ointment","Mupirocin","Other","2%","Ointment"},
            {"FUSIDIC","Fusidic Acid Cream","Fusidic Acid","Other","2%","Cream"},
            // Injectables & IV
            {"NORMALSALINE","Normal Saline 500","Sodium Chloride 0.9%","Other","0.9%","Injection"},
            {"DNS","Dextrose NS","Dextrose + Normal Saline","Other","5%/0.9%","Injection"},
            {"D5W","Dextrose 5%","Dextrose 5% in Water","Other","5%","Injection"},
            {"RINGER","Ringer's Lactate","Lactated Ringer's","Other","—","Injection"},
            {"POTASSIUMCL","Potassium Chloride","Potassium Chloride","Other","15%","Injection"},
            {"MGSO4","Magnesium Sulphate","Magnesium Sulphate","Other","50%","Injection"},
            {"ATROPINE","Atropine 0.6","Atropine","Other","0.6mg/ml","Injection"},
            {"EPINEPHRINE","Epinephrine 1mg","Epinephrine","Other","1mg/ml","Injection"},
            {"MIDAZOLAM","Midazolam 5","Midazolam","Psychotropic","5mg/ml","Injection"},
            {"KETAMINE","Ketamine 500","Ketamine","Other","500mg/10ml","Injection"},
            {"FENTANYL","Fentanyl 100","Fentanyl","Analgesic","100mcg/2ml","Injection"},
            {"PROPOFOL","Propofol 200","Propofol","Other","200mg/20ml","Injection"},
            {"LIGNOCAINE","Lignocaine 2%","Lignocaine","Analgesic","2%","Injection"},
            {"OXYTOCIN","Oxytocin 10IU","Oxytocin","Other","10IU/ml","Injection"},
            {"ERGOMETRINE","Ergometrine 0.5","Ergometrine","Other","0.5mg/ml","Injection"},
        };

        stock.lock(Arrays.stream(drugs).map(d -> (String) d[0]).toList());
        int added = 0;
        List<String> skipped = new ArrayList<>();
        int idx = 0;
        for (Object[] d : drugs) {
            String code = (String) d[0];
            Medicine m = new Medicine();
            m.setMedicineCode(code);
            if (medicineRepo.existsByMedicineCode(code) || stock.start(m) != null) { skipped.add(code); continue; }
            m.setMedicineName((String) d[1]);
            m.setGenericName((String) d[2]);
            m.setCategory((String) d[3]);
            m.setStrength((String) d[4]);
            m.setDosageForm((String) d[5]);
            if (m.getStock() == null) m.setStock(100);
            m.setReorderLevel(20);
            m.setUnitPrice(new BigDecimal("10.00"));
            m.setSellingPrice(new BigDecimal("15.00"));
            m.setStatus("ACTIVE");
            m.setBatchNumber(batchFor(code, idx));
            m.setExpiryDate(expiryFor(idx));
            medicineRepo.save(m);
            added++;
            idx++;
        }
        return ResponseEntity.ok(Map.of("added", added, "skipped", skipped.size()));
    }

    /** Patch manufacturer, unitPrice, sellingPrice, reorderLevel on seeded medicines missing them. */
    @PostMapping("/patch-details")
    @PreAuthorize(ADMIN)
    @Transactional
    public ResponseEntity<?> patchDetails() {
        // code → { manufacturer, unitPrice, sellingPrice }
        Map<String, Object[]> details = Map.ofEntries(
            // Analgesics
            Map.entry("PCM500",  new Object[]{"Cipla Ltd", 5.00, 8.00}),
            Map.entry("PCM1G",   new Object[]{"Sun Pharma", 8.00, 12.00}),
            Map.entry("PCM125S", new Object[]{"Piramal Healthcare", 18.00, 25.00}),
            Map.entry("IBU200",  new Object[]{"Abbott India", 6.00, 10.00}),
            Map.entry("IBU400",  new Object[]{"Abbott India", 8.00, 13.00}),
            Map.entry("IBU600",  new Object[]{"Abbott India", 10.00, 16.00}),
            Map.entry("DICLO50", new Object[]{"Novartis India", 5.00, 8.00}),
            Map.entry("DICLO75I",new Object[]{"Novartis India", 25.00, 40.00}),
            Map.entry("NAPROX",  new Object[]{"Dr. Reddy's", 9.00, 14.00}),
            Map.entry("ASPIRIN", new Object[]{"Bayer Zydus", 2.00, 4.00}),
            Map.entry("ASP300",  new Object[]{"Bayer Zydus", 3.00, 5.00}),
            Map.entry("TRAMADOL",new Object[]{"Mankind Pharma", 12.00, 18.00}),
            Map.entry("MORPH10", new Object[]{"Neon Laboratories", 15.00, 22.00}),
            Map.entry("CODEIN",  new Object[]{"Sanofi India", 18.00, 28.00}),
            Map.entry("MEFENAMIC",new Object[]{"Pfizer India", 10.00, 16.00}),
            Map.entry("KETOROLAC",new Object[]{"Sun Pharma", 30.00, 45.00}),
            Map.entry("ETORICOXIB",new Object[]{"MSD India", 35.00, 52.00}),
            // Antibiotics
            Map.entry("AMOX250", new Object[]{"Cipla Ltd", 7.00, 12.00}),
            Map.entry("AMOX500", new Object[]{"Cipla Ltd", 10.00, 16.00}),
            Map.entry("AMOXCLAV",new Object[]{"GlaxoSmithKline", 28.00, 42.00}),
            Map.entry("AZITHRO", new Object[]{"Pfizer India", 40.00, 60.00}),
            Map.entry("AZITHRO250",new Object[]{"Pfizer India", 25.00, 38.00}),
            Map.entry("CIPROFLOX",new Object[]{"Bayer Zydus", 12.00, 18.00}),
            Map.entry("CIPRO250",new Object[]{"Bayer Zydus", 8.00, 13.00}),
            Map.entry("DOXY100", new Object[]{"Abbott India", 9.00, 14.00}),
            Map.entry("METRO400",new Object[]{"Sanofi India", 5.00, 8.00}),
            Map.entry("METRO500I",new Object[]{"Sanofi India", 55.00, 80.00}),
            Map.entry("CEFIXIME",new Object[]{"Lupin Ltd", 18.00, 28.00}),
            Map.entry("CEFTRIAXONE",new Object[]{"Roche India", 80.00, 120.00}),
            Map.entry("CEFPODOXIME",new Object[]{"Torrent Pharma", 22.00, 33.00}),
            Map.entry("CEFALEXIN",new Object[]{"Cipla Ltd", 12.00, 18.00}),
            Map.entry("CLINDAMYCIN",new Object[]{"Pfizer India", 20.00, 30.00}),
            Map.entry("CLARITHRO",new Object[]{"Abbott India", 45.00, 68.00}),
            Map.entry("ERYTHRO", new Object[]{"Abbott India", 12.00, 18.00}),
            Map.entry("LEVOFLOX",new Object[]{"Dr. Reddy's", 22.00, 33.00}),
            Map.entry("MOXIFLOX",new Object[]{"Bayer Zydus", 38.00, 57.00}),
            Map.entry("LINEZOLID",new Object[]{"Pfizer India", 120.00, 180.00}),
            Map.entry("COTRIMOX",new Object[]{"Roche India", 4.00, 7.00}),
            Map.entry("NITROFURANT",new Object[]{"Cipla Ltd", 15.00, 22.00}),
            // Antihypertensives
            Map.entry("AMLODIP5",new Object[]{"Pfizer India", 5.00, 8.00}),
            Map.entry("AMLODIP10",new Object[]{"Pfizer India", 8.00, 13.00}),
            Map.entry("ATENOLOL",new Object[]{"AstraZeneca India", 3.00, 5.00}),
            Map.entry("METOPROLOL",new Object[]{"AstraZeneca India", 12.00, 18.00}),
            Map.entry("ENALAPRIL",new Object[]{"Merck India", 4.00, 7.00}),
            Map.entry("LISINOPRIL",new Object[]{"Merck India", 6.00, 10.00}),
            Map.entry("RAMIPRIL",new Object[]{"Sanofi India", 8.00, 13.00}),
            Map.entry("LOSARTAN",new Object[]{"MSD India", 10.00, 16.00}),
            Map.entry("VALSARTAN",new Object[]{"Novartis India", 18.00, 27.00}),
            Map.entry("TELMISARTAN",new Object[]{"Boehringer Ingelheim", 12.00, 18.00}),
            Map.entry("HYDROCHLOR",new Object[]{"Merck India", 3.00, 5.00}),
            Map.entry("FUROSEMIDE",new Object[]{"Sanofi India", 4.00, 7.00}),
            Map.entry("SPIRONOL",new Object[]{"Pfizer India", 8.00, 13.00}),
            Map.entry("NIFEDIPINE",new Object[]{"Bayer Zydus", 5.00, 8.00}),
            Map.entry("CARVEDILOL",new Object[]{"GlaxoSmithKline", 10.00, 16.00}),
            Map.entry("BISOPROLOL",new Object[]{"Merck India", 8.00, 13.00}),
            Map.entry("PRAZOSIN",new Object[]{"Pfizer India", 6.00, 10.00})
        );

        // Extended details for remaining codes
        Map<String, Object[]> details2 = new java.util.HashMap<>();
        details2.put("METFORMIN",   new Object[]{"Sun Pharma", 4.00, 7.00});
        details2.put("METFORM1G",   new Object[]{"Sun Pharma", 7.00, 11.00});
        details2.put("GLIBENCL",    new Object[]{"Sanofi India", 3.00, 5.00});
        details2.put("GLIMEPIRIDE", new Object[]{"Sanofi India", 8.00, 13.00});
        details2.put("GLICLAZIDE",  new Object[]{"Servier India", 9.00, 14.00});
        details2.put("SITAGLIPTIN", new Object[]{"MSD India", 45.00, 68.00});
        details2.put("EMPAGLIFLOZ", new Object[]{"Boehringer Ingelheim", 55.00, 83.00});
        details2.put("DAPAGLIFLOZ", new Object[]{"AstraZeneca India", 52.00, 78.00});
        details2.put("INSULINR",    new Object[]{"Novo Nordisk India", 180.00, 250.00});
        details2.put("INSULINNPH",  new Object[]{"Novo Nordisk India", 190.00, 270.00});
        details2.put("INSULINGLAR", new Object[]{"Sanofi India", 350.00, 490.00});
        details2.put("PIOGLITAZ",   new Object[]{"Takeda India", 10.00, 16.00});
        details2.put("OMEPRAZOLE",  new Object[]{"AstraZeneca India", 6.00, 10.00});
        details2.put("OMEPRAZ40",   new Object[]{"AstraZeneca India", 10.00, 16.00});
        details2.put("PANTOPRAZ",   new Object[]{"Pfizer India", 8.00, 13.00});
        details2.put("RABEPRAZOLE", new Object[]{"Eisai India", 12.00, 18.00});
        details2.put("ESOMEPRAZOLE",new Object[]{"AstraZeneca India", 18.00, 27.00});
        details2.put("RANITIDINE",  new Object[]{"GlaxoSmithKline", 5.00, 8.00});
        details2.put("DOMPERIDONE", new Object[]{"Sanofi India", 5.00, 8.00});
        details2.put("METOCLOPRAM", new Object[]{"Sanofi India", 4.00, 7.00});
        details2.put("ONDANSETRON", new Object[]{"GlaxoSmithKline", 12.00, 18.00});
        details2.put("ONDANS8I",    new Object[]{"GlaxoSmithKline", 35.00, 52.00});
        details2.put("LOPERAMIDE",  new Object[]{"Janssen India", 5.00, 8.00});
        details2.put("LACTULOSE",   new Object[]{"Abbott India", 80.00, 120.00});
        details2.put("BISACODYL",   new Object[]{"Boehringer Ingelheim", 3.00, 5.00});
        details2.put("MESALAZINE",  new Object[]{"Ferring India", 28.00, 42.00});
        details2.put("SUCRALFATE",  new Object[]{"Abbott India", 8.00, 13.00});
        details2.put("MAALOX",      new Object[]{"Sanofi India", 55.00, 80.00});
        details2.put("ATORVASTATIN",new Object[]{"Pfizer India", 10.00, 16.00});
        details2.put("ATORVAST40",  new Object[]{"Pfizer India", 18.00, 27.00});
        details2.put("ROSUVASTATIN",new Object[]{"AstraZeneca India", 22.00, 33.00});
        details2.put("SIMVASTATIN", new Object[]{"MSD India", 8.00, 13.00});
        details2.put("DIGOXIN",     new Object[]{"GlaxoSmithKline", 4.00, 7.00});
        details2.put("WARFARIN",    new Object[]{"Bristol Myers Squibb", 6.00, 10.00});
        details2.put("CLOPIDOGREL", new Object[]{"Sanofi India", 18.00, 27.00});
        details2.put("RIVAROXABAN", new Object[]{"Bayer Zydus", 80.00, 120.00});
        details2.put("APIXABAN",    new Object[]{"Bristol Myers Squibb", 75.00, 112.00});
        details2.put("ENOXAPARIN",  new Object[]{"Sanofi India", 180.00, 270.00});
        details2.put("HEPARIN",     new Object[]{"Pfizer India", 45.00, 68.00});
        details2.put("ISOSORBIDE",  new Object[]{"Sun Pharma", 4.00, 7.00});
        details2.put("GTN",         new Object[]{"Nitroglycerin India", 120.00, 180.00});
        details2.put("IVABRADINE",  new Object[]{"Servier India", 35.00, 52.00});
        details2.put("AMIODARONE",  new Object[]{"Sanofi India", 18.00, 27.00});
        details2.put("SALBUTAMOL",  new Object[]{"GlaxoSmithKline", 95.00, 140.00});
        details2.put("SALB2T",      new Object[]{"GlaxoSmithKline", 4.00, 7.00});
        details2.put("SALB4T",      new Object[]{"GlaxoSmithKline", 6.00, 10.00});
        details2.put("BUDESONIDE",  new Object[]{"AstraZeneca India", 180.00, 270.00});
        details2.put("FLUTICASONE", new Object[]{"GlaxoSmithKline", 220.00, 330.00});
        details2.put("FORMOTEROL",  new Object[]{"AstraZeneca India", 150.00, 225.00});
        details2.put("IPRATROPIUM", new Object[]{"Boehringer Ingelheim", 130.00, 195.00});
        details2.put("TIOTROPIUM",  new Object[]{"Boehringer Ingelheim", 280.00, 420.00});
        details2.put("MONTELUKAST", new Object[]{"MSD India", 20.00, 30.00});
        details2.put("THEOPHYLLINE",new Object[]{"Abbott India", 8.00, 13.00});
        details2.put("DEXTROMETH",  new Object[]{"Pfizer India", 45.00, 68.00});
        details2.put("BROMHEXINE",  new Object[]{"Boehringer Ingelheim", 5.00, 8.00});
        details2.put("AMBROXOL",    new Object[]{"Boehringer Ingelheim", 6.00, 10.00});
        details2.put("LEVOCETRIZINE",new Object[]{"UCB India", 5.00, 8.00});
        details2.put("CETIRIZINE",  new Object[]{"UCB India", 4.00, 7.00});
        details2.put("LORATADINE",  new Object[]{"Bayer Zydus", 5.00, 8.00});
        details2.put("FEXOFENADINE",new Object[]{"Sanofi India", 12.00, 18.00});
        details2.put("CHLORPHENAMINE",new Object[]{"Pfizer India", 2.00, 4.00});
        details2.put("PROMETHAZINE",new Object[]{"Sanofi India", 4.00, 7.00});
        details2.put("DIAZEPAM",    new Object[]{"Roche India", 2.00, 4.00});
        details2.put("CLONAZEPAM",  new Object[]{"Roche India", 6.00, 10.00});
        details2.put("ALPRAZOLAM",  new Object[]{"Pfizer India", 4.00, 7.00});
        details2.put("SERTRALINE",  new Object[]{"Pfizer India", 15.00, 22.00});
        details2.put("FLUOXETINE",  new Object[]{"Eli Lilly India", 8.00, 13.00});
        details2.put("ESCITALOPRAM",new Object[]{"Lundbeck India", 12.00, 18.00});
        details2.put("AMITRIPTYLINE",new Object[]{"Merck India", 3.00, 5.00});
        details2.put("RISPERIDONE", new Object[]{"Janssen India", 10.00, 16.00});
        details2.put("QUETIAPINE",  new Object[]{"AstraZeneca India", 28.00, 42.00});
        details2.put("HALOPERIDOL", new Object[]{"Janssen India", 4.00, 7.00});
        details2.put("PHENOBARB",   new Object[]{"Sanofi India", 2.00, 4.00});
        details2.put("VALPROATE",   new Object[]{"Abbott India", 8.00, 13.00});
        details2.put("CARBAMAZEPINE",new Object[]{"Novartis India", 5.00, 8.00});
        details2.put("LEVETIRACETAM",new Object[]{"UCB India", 25.00, 38.00});
        details2.put("PREGABALIN",  new Object[]{"Pfizer India", 18.00, 27.00});
        details2.put("GABAPENTIN",  new Object[]{"Pfizer India", 12.00, 18.00});
        details2.put("METHYLDOPA",  new Object[]{"Merck India", 6.00, 10.00});
        details2.put("VITB1",       new Object[]{"Abbott India", 3.00, 5.00});
        details2.put("VITB6",       new Object[]{"Abbott India", 2.00, 4.00});
        details2.put("VITB12",      new Object[]{"Merck India", 8.00, 13.00});
        details2.put("VITBCOMPLEX", new Object[]{"Pfizer India", 4.00, 7.00});
        details2.put("VITC",        new Object[]{"Roche India", 5.00, 8.00});
        details2.put("VITD3",       new Object[]{"Abbott India", 25.00, 38.00});
        details2.put("VITD3400",    new Object[]{"Abbott India", 5.00, 8.00});
        details2.put("FOLICACID",   new Object[]{"Sun Pharma", 1.00, 2.00});
        details2.put("FERROUSSULPH",new Object[]{"Cipla Ltd", 3.00, 5.00});
        details2.put("FERROUSGLUC", new Object[]{"Cipla Ltd", 4.00, 7.00});
        details2.put("CALCIUM500",  new Object[]{"Pfizer India", 6.00, 10.00});
        details2.put("CALCIUMMAG",  new Object[]{"Pfizer India", 10.00, 16.00});
        details2.put("ZINC",        new Object[]{"Sun Pharma", 3.00, 5.00});
        details2.put("OMEGAFISH",   new Object[]{"Reckitt Benckiser", 15.00, 22.00});
        details2.put("FLUCONAZOLE", new Object[]{"Pfizer India", 30.00, 45.00});
        details2.put("ITRACONAZOLE",new Object[]{"Janssen India", 45.00, 68.00});
        details2.put("CLOTRIMAZOLE",new Object[]{"Bayer Zydus", 25.00, 38.00});
        details2.put("KETOCONAZOLE",new Object[]{"Janssen India", 12.00, 18.00});
        details2.put("NYSTATIN",    new Object[]{"Bristol Myers Squibb", 8.00, 13.00});
        details2.put("TERBINAFINE", new Object[]{"Novartis India", 35.00, 52.00});
        details2.put("MICONAZOLE",  new Object[]{"Janssen India", 28.00, 42.00});
        details2.put("ACYCLOVIR",   new Object[]{"GlaxoSmithKline", 12.00, 18.00});
        details2.put("ACYCLOV400",  new Object[]{"GlaxoSmithKline", 18.00, 27.00});
        details2.put("OSELTAMIVIR", new Object[]{"Roche India", 65.00, 98.00});
        details2.put("VALACYCLOVIR",new Object[]{"GlaxoSmithKline", 55.00, 83.00});
        details2.put("PREDNISOLONE",new Object[]{"Pfizer India", 3.00, 5.00});
        details2.put("PRED20",      new Object[]{"Pfizer India", 6.00, 10.00});
        details2.put("DEXAMETHASONE",new Object[]{"MSD India", 2.00, 4.00});
        details2.put("DEXA4I",      new Object[]{"MSD India", 18.00, 27.00});
        details2.put("HYDROCORTISONE",new Object[]{"Pfizer India", 45.00, 68.00});
        details2.put("METHYLPRED",  new Object[]{"Pfizer India", 12.00, 18.00});
        details2.put("BETAMETHASONE",new Object[]{"GlaxoSmithKline", 30.00, 45.00});
        details2.put("CIPROEYEDROPS",new Object[]{"Alcon India", 55.00, 82.00});
        details2.put("TOBRAMYCIN",  new Object[]{"Alcon India", 65.00, 98.00});
        details2.put("PREDEYEDROPS",new Object[]{"Alcon India", 45.00, 68.00});
        details2.put("TIMOLOL",     new Object[]{"Merck India", 40.00, 60.00});
        details2.put("XYLOMETA",    new Object[]{"Bayer Zydus", 55.00, 82.00});
        details2.put("NASAL SALINE",new Object[]{"Cipla Ltd", 65.00, 98.00});
        details2.put("CALAMINE",    new Object[]{"GlaxoSmithKline", 45.00, 68.00});
        details2.put("PERMETHRIN",  new Object[]{"GlaxoSmithKline", 55.00, 82.00});
        details2.put("CLOBETASOL",  new Object[]{"GlaxoSmithKline", 35.00, 52.00});
        details2.put("BENZOYLPEROX",new Object[]{"Galderma India", 55.00, 82.00});
        details2.put("MUPIROCIN",   new Object[]{"GlaxoSmithKline", 45.00, 68.00});
        details2.put("FUSIDIC",     new Object[]{"Leo Pharma India", 55.00, 82.00});
        details2.put("NORMALSALINE",new Object[]{"Baxter India", 35.00, 52.00});
        details2.put("DNS",         new Object[]{"Baxter India", 45.00, 68.00});
        details2.put("D5W",         new Object[]{"Baxter India", 40.00, 60.00});
        details2.put("RINGER",      new Object[]{"Baxter India", 38.00, 57.00});
        details2.put("POTASSIUMCL", new Object[]{"Baxter India", 28.00, 42.00});
        details2.put("MGSO4",       new Object[]{"Pfizer India", 22.00, 33.00});
        details2.put("ATROPINE",    new Object[]{"Sun Pharma", 12.00, 18.00});
        details2.put("EPINEPHRINE", new Object[]{"Sun Pharma", 18.00, 27.00});
        details2.put("MIDAZOLAM",   new Object[]{"Roche India", 35.00, 52.00});
        details2.put("KETAMINE",    new Object[]{"Pfizer India", 80.00, 120.00});
        details2.put("FENTANYL",    new Object[]{"Janssen India", 45.00, 68.00});
        details2.put("PROPOFOL",    new Object[]{"AstraZeneca India", 180.00, 270.00});
        details2.put("LIGNOCAINE",  new Object[]{"AstraZeneca India", 22.00, 33.00});
        details2.put("OXYTOCIN",    new Object[]{"Novartis India", 25.00, 38.00});
        details2.put("ERGOMETRINE", new Object[]{"Sun Pharma", 18.00, 27.00});

        stock.lock(medicineRepo.findAllCodes());
        List<Medicine> all = medicineRepo.findAll();
        int patched = 0;
        for (Medicine m : all) {
            Object[] d = details.containsKey(m.getMedicineCode()) ? details.get(m.getMedicineCode()) : details2.get(m.getMedicineCode());
            if (d == null) continue;
            boolean changed = false;
            if (m.getManufacturer() == null || m.getManufacturer().isBlank()) {
                m.setManufacturer((String) d[0]); changed = true;
            }
            if (m.getUnitPrice() == null) {
                m.setUnitPrice(new BigDecimal(d[1].toString())); changed = true;
            }
            if (m.getSellingPrice() == null || m.getSellingPrice().compareTo(new BigDecimal("15.00")) == 0) {
                m.setSellingPrice(new BigDecimal(d[2].toString())); changed = true;
            }
            if (changed) { medicineRepo.save(m); patched++; }
        }
        return ResponseEntity.ok(Map.of("patched", patched, "total", all.size()));
    }

    /** Patch batch + expiry on all medicines that are missing them. */
    @PostMapping("/patch-batch-expiry")
    @PreAuthorize(ADMIN)
    @Transactional
    public ResponseEntity<?> patchBatchExpiry() {
        stock.lock(medicineRepo.findAllCodes());
        List<Medicine> all = medicineRepo.findAll();
        int patched = 0;
        int i = 0;
        for (Medicine m : all) {
            boolean changed = false;
            if (m.getBatchNumber() == null || m.getBatchNumber().isBlank()) {
                m.setBatchNumber(batchFor(m.getMedicineCode(), i));
                changed = true;
            }
            if (m.getExpiryDate() == null) {
                m.setExpiryDate(expiryFor(i));
                changed = true;
            }
            if (changed) { medicineRepo.save(m); patched++; }
            i++;
        }
        return ResponseEntity.ok(Map.of("patched", patched, "total", all.size()));
    }

    private String batchFor(String code, int idx) {
        // Deterministic batch: B + year + sequential 4-digit
        int year = 2024 + (idx % 3); // spreads across 2024, 2025, 2026
        return String.format("B%d-%04d", year, (idx % 9999) + 1);
    }

    private LocalDate expiryFor(int idx) {
        // Stagger expiry: 12–36 months from now, cycling
        int months = 12 + ((idx * 7) % 25); // 12 to 36 months
        return LocalDate.now().plusMonths(months);
    }
}
