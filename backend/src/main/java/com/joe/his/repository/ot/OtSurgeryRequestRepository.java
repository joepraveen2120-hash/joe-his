package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtSurgeryRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtSurgeryRequestRepository extends JpaRepository<OtSurgeryRequest, Long> {
    List<OtSurgeryRequest> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    List<OtSurgeryRequest> findAllByOrderByCreatedDateDesc();
    Optional<OtSurgeryRequest> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
