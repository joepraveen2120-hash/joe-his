package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtSafetyChecklist;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtSafetyChecklistRepository extends JpaRepository<OtSafetyChecklist, Long> {
    List<OtSafetyChecklist> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtSafetyChecklist> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
