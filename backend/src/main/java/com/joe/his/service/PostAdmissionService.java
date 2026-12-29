package com.joe.his.service;

import com.joe.his.entity.appointment.Appointment;
import com.joe.his.entity.clinical.Consultation;
import com.joe.his.entity.adt.Admission;
import com.joe.his.entity.ipd.IpdEncounter;
import com.joe.his.repository.AppointmentRepository;
import com.joe.his.repository.ConsultationRepository;
import com.joe.his.repository.ipd.IpdEncounterRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

/**
 * Fires after a PENDING admission is confirmed (status → ADMITTED).
 * Responsibilities:
 *   1. Generate and persist an IpdEncounter linked to the Admission.
 *   2. Close the OPD Appointment (COMPLETED + outcome = ADMITTED_TO_IPD).
 *   3. Mark the OPD Consultation as COMPLETED + outcome = ADMITTED_TO_IPD.
 *   4. Write the IP encounter number back to both OPD records for cross-reference.
 */
@Service
@RequiredArgsConstructor
public class PostAdmissionService {

    private final IpdEncounterRepository encounterRepo;
    private final AppointmentRepository  appointmentRepo;
    private final ConsultationRepository consultationRepo;
    private final RecordNumbers numbers;

    @Transactional
    public IpdEncounter execute(Admission admission) {

        // ── 1. Create IPD Encounter ──────────────────────────────────────────
        IpdEncounter encounter = new IpdEncounter();
        encounter.setAdmission(admission);
        encounter.setPatient(admission.getPatient());
        encounter.setAdmittingDoctor(admission.getDoctor());
        encounter.setAdmittedAt(LocalDateTime.now());
        encounter.setStatus(IpdEncounter.Status.ACTIVE);
        encounter.setAdmissionDiagnosis(admission.getAdmissionReason());

        // ── 2. Link source OPD appointment (if this admission came from OPD) ─
        Appointment sourceAppointment = null;
        if (admission.getAppointmentId() != null) {
            sourceAppointment = appointmentRepo.findById(admission.getAppointmentId()).orElse(null);
        }

        if (sourceAppointment != null) {
            encounter.setSourceAppointment(sourceAppointment);

            // Pull OPD diagnosis into IPD encounter for context
            consultationRepo.findByAppointmentId(sourceAppointment.getId()).ifPresent(c -> {
                encounter.setClinicalSummaryFromOpd(c.getAssessment());
                encounter.setIcd10Code(c.getIcd10Code());
                if (c.getDiagnosisDescription() != null)
                    encounter.setAdmissionDiagnosis(c.getDiagnosisDescription());
            });
        }

        IpdEncounter saved = numbers.save(RecordNumbers.Kind.IPD_ENCOUNTER, encounter, IpdEncounter::setEncounterNumber, encounterRepo);

        // ── 3. Close OPD Appointment ─────────────────────────────────────────
        if (sourceAppointment != null) {
            sourceAppointment.setStatus(Appointment.Status.COMPLETED);
            sourceAppointment.setOutcome(Appointment.Outcome.ADMITTED_TO_IPD);
            sourceAppointment.setIpdEncounterNumber(saved.getEncounterNumber());
            appointmentRepo.save(sourceAppointment);

            // ── 4. Close OPD Consultation ────────────────────────────────────
            consultationRepo.findByAppointmentId(sourceAppointment.getId()).ifPresent(c -> {
                c.setStatus(Consultation.Status.COMPLETED);
                c.setOutcome("ADMITTED_TO_IPD");
                c.setIpdEncounterNumber(saved.getEncounterNumber());
                consultationRepo.save(c);
            });
        }

        return saved;
    }
}
