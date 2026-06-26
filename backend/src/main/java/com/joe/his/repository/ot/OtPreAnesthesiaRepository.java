package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtPreAnesthesia;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtPreAnesthesiaRepository extends JpaRepository<OtPreAnesthesia, Long> {
    List<OtPreAnesthesia> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtPreAnesthesia> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
