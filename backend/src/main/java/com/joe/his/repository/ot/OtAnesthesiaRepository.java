package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtAnesthesia;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtAnesthesiaRepository extends JpaRepository<OtAnesthesia, Long> {
    List<OtAnesthesia> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtAnesthesia> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
