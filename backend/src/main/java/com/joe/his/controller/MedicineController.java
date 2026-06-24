package com.joe.his.controller;

import com.joe.his.entity.pharmacy.Medicine;
import com.joe.his.repository.MedicineRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/medicines")
@RequiredArgsConstructor
public class MedicineController {

    private final MedicineRepository medicineRepo;

    @GetMapping
    public List<Medicine> getAll() { return medicineRepo.findAll(); }

    @GetMapping("/active")
    public List<Medicine> getActive() { return medicineRepo.findByStatus("ACTIVE"); }

    @PostMapping
    public ResponseEntity<?> create(@RequestBody Medicine medicine) {
        if (medicineRepo.existsByMedicineCode(medicine.getMedicineCode()))
            return ResponseEntity.badRequest().body("Medicine code already exists");
        return ResponseEntity.ok(medicineRepo.save(medicine));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Medicine updated) {
        return medicineRepo.findById(id).map(m -> {
            m.setMedicineName(updated.getMedicineName());
            m.setGenericName(updated.getGenericName());
            m.setCategory(updated.getCategory());
            m.setStrength(updated.getStrength());
            m.setDosageForm(updated.getDosageForm());
            m.setManufacturer(updated.getManufacturer());
            m.setBatchNumber(updated.getBatchNumber());
            m.setExpiryDate(updated.getExpiryDate());
            m.setStock(updated.getStock());
            m.setReorderLevel(updated.getReorderLevel());
            m.setUnitPrice(updated.getUnitPrice());
            m.setSellingPrice(updated.getSellingPrice());
            m.setLocation(updated.getLocation());
            m.setStatus(updated.getStatus());
            return ResponseEntity.ok(medicineRepo.save(m));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (!medicineRepo.existsById(id)) return ResponseEntity.notFound().build();
        medicineRepo.deleteById(id);
        return ResponseEntity.ok(Map.of("deleted", id));
    }

    /** Seed common drugs — skips any code that already exists. */
    @PostMapping("/seed")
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

        int added = 0;
        List<String> skipped = new ArrayList<>();
        int idx = 0;
        for (Object[] d : drugs) {
            String code = (String) d[0];
            if (medicineRepo.existsByMedicineCode(code)) { skipped.add(code); continue; }
            Medicine m = new Medicine();
            m.setMedicineCode(code);
            m.setMedicineName((String) d[1]);
            m.setGenericName((String) d[2]);
            m.setCategory((String) d[3]);
            m.setStrength((String) d[4]);
            m.setDosageForm((String) d[5]);
            m.setStock(100);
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

    /** Patch batch + expiry on all medicines that are missing them. */
    @PostMapping("/patch-batch-expiry")
    public ResponseEntity<?> patchBatchExpiry() {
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
