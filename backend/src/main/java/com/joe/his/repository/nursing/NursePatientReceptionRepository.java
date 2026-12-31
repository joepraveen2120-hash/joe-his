package com.joe.his.repository.nursing;

import com.joe.his.entity.nursing.NursePatientReception;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface NursePatientReceptionRepository extends JpaRepository<NursePatientReception, Long> {
    List<NursePatientReception> findByAdmissionIdOrderById(Long admissionId);
    Optional<NursePatientReception> findFirstByAdmissionIdOrderByReceivedDateTimeDesc(Long admissionId);
}
