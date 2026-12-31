package com.joe.his.repository.emergency;

import com.joe.his.entity.emergency.EmergencyVisit;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface EmergencyVisitRepository extends JpaRepository<EmergencyVisit, Long> {
    List<EmergencyVisit> findByStatusInOrderByArrivedAtAscIdAsc(Collection<EmergencyVisit.Status> statuses);
    List<EmergencyVisit> findByArrivedAtBetweenOrderByArrivedAtDescIdDesc(LocalDateTime from, LocalDateTime to);
    List<EmergencyVisit> findByPatientIdOrderByArrivedAtDescIdDesc(Long patientId);
    List<EmergencyVisit> findByAdmissionIdOrderByIdDesc(Long admissionId);
    boolean existsByAdmissionIdAndMedicoLegalTrue(Long admissionId);
    long countByStatusIn(Collection<EmergencyVisit.Status> statuses);
}
