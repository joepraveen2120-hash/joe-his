package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtPreOpAssessment;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtPreOpAssessmentRepository extends JpaRepository<OtPreOpAssessment, Long> {
    List<OtPreOpAssessment> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtPreOpAssessment> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
