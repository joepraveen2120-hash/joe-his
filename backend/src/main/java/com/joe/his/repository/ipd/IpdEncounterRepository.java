package com.joe.his.repository.ipd;

import com.joe.his.entity.ipd.IpdEncounter;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface IpdEncounterRepository extends JpaRepository<IpdEncounter, Long> {

    Optional<IpdEncounter> findByAdmissionId(Long admissionId);

    Optional<IpdEncounter> findByEncounterNumber(String encounterNumber);

    List<IpdEncounter> findByPatientIdOrderByAdmittedAtDesc(Long patientId);

    List<IpdEncounter> findByStatus(IpdEncounter.Status status);

    Optional<IpdEncounter> findBySourceAppointmentId(Long appointmentId);
}
