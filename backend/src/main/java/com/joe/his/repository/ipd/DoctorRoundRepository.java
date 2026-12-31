package com.joe.his.repository.ipd;

import com.joe.his.entity.ipd.DoctorRound;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DoctorRoundRepository extends JpaRepository<DoctorRound, Long> {
    List<DoctorRound> findByAdmissionIdOrderByRoundAtDescIdDesc(Long admissionId);
}
