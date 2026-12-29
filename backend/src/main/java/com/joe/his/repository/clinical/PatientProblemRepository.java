package com.joe.his.repository.clinical;

import com.joe.his.entity.clinical.PatientProblem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PatientProblemRepository extends JpaRepository<PatientProblem, Long> {
    List<PatientProblem> findByPatientIdOrderByStatusAscIdDesc(Long patientId);
}
