package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtConsent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface OtConsentRepository extends JpaRepository<OtConsent, Long> {
    List<OtConsent> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
