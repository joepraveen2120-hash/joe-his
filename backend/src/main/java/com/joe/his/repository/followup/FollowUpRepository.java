package com.joe.his.repository.followup;

import com.joe.his.entity.clinical.Consultation;
import com.joe.his.entity.followup.FollowUp;
import com.joe.his.entity.ipd.DischargeSummary;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface FollowUpRepository extends JpaRepository<FollowUp, Long> {
    List<FollowUp> findAllByOrderByDueDateAscIdAsc();
    List<FollowUp> findByPatientIdOrderByDueDateDescIdDesc(Long patientId);
    boolean existsByAdmissionId(Long admissionId);
    List<FollowUp> findByEmergencyVisitIdOrderById(Long visitId);
    long countByStatusAndDueDateLessThanEqual(String status, LocalDate day);

    /** A patient admitted from the visit is followed up after the discharge instead. */
    @Query("SELECT c FROM Consultation c WHERE c.followUpDate >= :since AND (c.outcome IS NULL OR c.outcome <> 'ADMITTED_TO_IPD') " +
           "AND NOT EXISTS (SELECT f.id FROM FollowUp f WHERE f.consultation = c) ORDER BY c.id")
    List<Consultation> findVisitsWithoutFollowUp(@Param("since") LocalDate since);

    @Query("SELECT s FROM DischargeSummary s JOIN s.admission a WHERE s.followUpDate >= :since AND a.status = 'DISCHARGED' " +
           "AND (a.dischargeType IS NULL OR a.dischargeType <> 'EXPIRED') AND NOT EXISTS (SELECT f.id FROM FollowUp f WHERE f.admission = a) ORDER BY s.id")
    List<DischargeSummary> findStaysWithoutFollowUp(@Param("since") LocalDate since);
}
