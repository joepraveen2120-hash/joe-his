package com.joe.his.repository.bloodbank;

import com.joe.his.entity.bloodbank.BloodDonor;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BloodDonorRepository extends JpaRepository<BloodDonor, Long> {
    List<BloodDonor> findAllByOrderByFirstNameAscLastNameAscIdAsc();
}
