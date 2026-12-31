package com.joe.his.repository.ipd;

import com.joe.his.entity.ipd.IpdVitals;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface IpdVitalsRepository extends JpaRepository<IpdVitals, Long> {
    List<IpdVitals> findByAdmissionIdOrderById(Long admissionId);
    List<IpdVitals> findByAdmissionIdOrderByRecordedAtDescIdDesc(Long admissionId);
}
