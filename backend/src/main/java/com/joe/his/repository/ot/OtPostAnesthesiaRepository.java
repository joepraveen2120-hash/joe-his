package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtPostAnesthesia;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtPostAnesthesiaRepository extends JpaRepository<OtPostAnesthesia, Long> {
    List<OtPostAnesthesia> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtPostAnesthesia> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
