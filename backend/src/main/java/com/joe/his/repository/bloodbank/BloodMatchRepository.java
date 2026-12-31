package com.joe.his.repository.bloodbank;

import com.joe.his.entity.bloodbank.BloodMatch;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

public interface BloodMatchRepository extends JpaRepository<BloodMatch, Long> {
    List<BloodMatch> findByRequestIdInOrderByIdAsc(Collection<Long> requestIds);
    List<BloodMatch> findByStatusAndReservedUntilBeforeOrderByIdAsc(BloodMatch.Status status, LocalDateTime time);

    @EntityGraph(attributePaths = {"request", "unit"})
    List<BloodMatch> findByUnitIdOrderByIdDesc(Long unitId);

    @EntityGraph(attributePaths = {"request", "unit"})
    List<BloodMatch> findByRequestPatientIdAndIssuedAtNotNullOrderByIssuedAtDescIdDesc(Long patientId);

    @EntityGraph(attributePaths = {"request", "unit"})
    List<BloodMatch> findByIssuedAtBetweenOrderByIssuedAtDescIdDesc(LocalDateTime from, LocalDateTime to);
}
