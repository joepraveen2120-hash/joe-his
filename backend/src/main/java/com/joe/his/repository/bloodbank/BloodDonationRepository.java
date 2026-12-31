package com.joe.his.repository.bloodbank;

import com.joe.his.entity.bloodbank.BloodDonation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface BloodDonationRepository extends JpaRepository<BloodDonation, Long> {
    List<BloodDonation> findAllByOrderByCheckedAtDescIdDesc();
    List<BloodDonation> findByDonorIdOrderByCheckedAtDescIdDesc(Long donorId);
    List<BloodDonation> findByCheckedAtBetweenOrderByCheckedAtDescIdDesc(LocalDateTime from, LocalDateTime to);
}
