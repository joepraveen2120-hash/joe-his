package com.joe.his.repository.bloodbank;

import com.joe.his.entity.bloodbank.BloodUnit;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface BloodUnitRepository extends JpaRepository<BloodUnit, Long> {
    List<BloodUnit> findByStatusInOrderByExpiresAtAscIdAsc(Collection<BloodUnit.Status> statuses);
    List<BloodUnit> findByDonationIdOrderByIdAsc(Long donationId);
    List<BloodUnit> findByDiscardedAtBetweenOrderByDiscardedAtDescIdDesc(LocalDateTime from, LocalDateTime to);
    Optional<BloodUnit> findByUnitNumberIgnoreCase(String unitNumber);
}
