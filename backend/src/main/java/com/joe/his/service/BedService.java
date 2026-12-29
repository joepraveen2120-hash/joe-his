package com.joe.his.service;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.master.Bed;
import com.joe.his.entity.master.Ward;
import com.joe.his.repository.AdmissionRepository;
import com.joe.his.repository.BedRepository;
import com.joe.his.service.billing.BillingService;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional
public class BedService {

    private final BedRepository bedRepo;
    private final AdmissionRepository admissionRepo;
    private final BillingService billing;
    private final Locks locks;

    /** Moves an inpatient to a free bed. The bill is updated on both sides, so each night gets its own bed's rate. */
    public Admission move(Admission a, Bed target) {
        locks.patient(a.getPatient().getId(), a);
        if (a.getBed() != null && a.getBed().getId().equals(target.getId())) return a;
        billing.openForAdmission(a.getId());
        occupy(target);
        free(a.getBed(), "AVAILABLE");
        a.setBed(target);
        a.setWard(target.getWard());
        admissionRepo.saveAndFlush(a);
        billing.openForAdmission(a.getId());
        return a;
    }

    /** Moves an inpatient to a ward where no bed has been given yet. */
    public Admission moveToWard(Admission a, Ward ward) {
        locks.patient(a.getPatient().getId(), a);
        billing.openForAdmission(a.getId());
        free(a.getBed(), "AVAILABLE");
        a.setBed(null);
        a.setWard(ward);
        admissionRepo.saveAndFlush(a);
        billing.openForAdmission(a.getId());
        return a;
    }

    /** Takes a free bed for a patient. Fails when somebody else was faster. */
    public void occupy(Bed bed) {
        locks.bed(bed);
        if (!"AVAILABLE".equals(bed.getStatus()))
            throw ApiException.conflict("Bed " + bed.getBedNumber() + " is not available");
        bed.setStatus("OCCUPIED");
        bedRepo.save(bed);
    }

    public void free(Bed bed, String status) {
        if (bed == null) return;
        bed.setStatus(status);
        bedRepo.save(bed);
    }

    public Bed find(Long bedId) {
        if (bedId == null) throw ApiException.badRequest("Choose a bed");
        return bedRepo.findById(bedId).orElseThrow(() -> ApiException.notFound("Bed"));
    }
}
