package com.joe.his.repository.clinical;

import com.joe.his.entity.clinical.PatientAllergy;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PatientAllergyRepository extends JpaRepository<PatientAllergy, Long> {
    List<PatientAllergy> findByPatientIdOrderByStatusAscIdDesc(Long patientId);
}
