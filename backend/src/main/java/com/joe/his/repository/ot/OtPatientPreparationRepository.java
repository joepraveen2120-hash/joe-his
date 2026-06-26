package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtPatientPreparation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtPatientPreparationRepository extends JpaRepository<OtPatientPreparation, Long> {
    List<OtPatientPreparation> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtPatientPreparation> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
