package com.joe.his.repository.bloodbank;

import com.joe.his.entity.bloodbank.BloodRequest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface BloodRequestRepository extends JpaRepository<BloodRequest, Long> {
    List<BloodRequest> findByStatusOrderByNeededAtAscIdAsc(BloodRequest.Status status);
    List<BloodRequest> findByPatientIdOrderByRequestedAtDescIdDesc(Long patientId);
    List<BloodRequest> findByRequestedAtBetweenOrderByRequestedAtDescIdDesc(LocalDateTime from, LocalDateTime to);
    long countByStatus(BloodRequest.Status status);
}
