package com.joe.his.service;

import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.icu.IcuStay;
import com.joe.his.entity.ipd.DischargeSummary;
import com.joe.his.entity.ipd.IpdEncounter;
import com.joe.his.repository.PatientRepository;
import com.joe.his.repository.discharge.DischargeCaseRepository;
import com.joe.his.repository.icu.IcuStayRepository;
import com.joe.his.repository.ipd.*;
import com.joe.his.service.bloodbank.BloodRequestService;
import com.joe.his.util.ApiException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Runs once an admission is DISCHARGED, whichever screen did it (Discharge, IPD or Admission):
 * closes the inpatient encounter and any ICU stay, opens the medical record file and plans the follow-up.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class AfterDischargeService {

    private final IpdEncounterRepository encounterRepo;
    private final IcuStayRepository icuStayRepo;
    private final DischargeSummaryRepository summaryRepo;
    private final DischargeCaseRepository dischargeCaseRepo;
    private final PatientRepository patientRepo;
    private final MrdService mrd;
    private final FollowUpService followUps;
    private final BloodRequestService blood;

    /** The quick discharge in IPD and Admission must not bypass a discharge that is already being cleared. */
    @Transactional(readOnly = true)
    public void requireNoOpenCase(Admission a) {
        if (dischargeCaseRepo.findLiveByAdmission(a.getId()).stream().anyMatch(c -> "IN_PROGRESS".equals(c.getStatus())))
            throw ApiException.conflict("A discharge is in progress for this patient. Finish it in the Discharge module.");
    }

    public void run(Admission a, boolean medicoLegal) {
        String type = a.getDischargeType() == null ? "REGULAR" : a.getDischargeType();

        encounterRepo.findByAdmissionId(a.getId()).filter(e -> e.getStatus() == IpdEncounter.Status.ACTIVE).ifPresent(e -> {
            e.setDischargedAt(a.getDischargeDate());
            e.setStatus(switch (type) {
                case "EXPIRED" -> IpdEncounter.Status.EXPIRED;
                case "TRANSFERRED" -> IpdEncounter.Status.TRANSFERRED;
                case "ABSCONDED", "AGAINST_MEDICAL_ADVICE" -> IpdEncounter.Status.ABSCONDED;
                default -> IpdEncounter.Status.DISCHARGED;
            });
        });

        for (IcuStay s : icuStayRepo.findByAdmissionIdOrderByIdDesc(a.getId())) {
            if ("ACTIVE".equals(s.getStatus())) {
                s.setStatus("COMPLETED");
                s.setEndedAt(a.getDischargeDate());
                s.setOutcome("EXPIRED".equals(type) ? "DIED" : "AGAINST_MEDICAL_ADVICE".equals(type) ? "LAMA" : "TRANSFERRED_OUT");
            } else if ("REQUESTED".equals(s.getStatus())) {
                s.setStatus("DECLINED");
                s.setDeclineReason("Patient discharged");
            }
        }

        if ("EXPIRED".equals(type)) {
            a.getPatient().setStatus("DECEASED");
            patientRepo.save(a.getPatient());
        }

        DischargeSummary summary = summaryRepo.findByAdmissionId(a.getId()).orElse(null);
        mrd.createFor(a, medicoLegal);
        followUps.afterDischarge(a, summary);
        boolean dead = "EXPIRED".equals(type);
        blood.left(a.getPatient(), r -> dead || r.getAdmission() != null && r.getAdmission().getId().equals(a.getId()), dead ? "The patient has died" : "The patient was discharged");
    }
}
