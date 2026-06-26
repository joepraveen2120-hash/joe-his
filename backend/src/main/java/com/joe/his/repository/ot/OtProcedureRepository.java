package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtProcedure;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtProcedureRepository extends JpaRepository<OtProcedure, Long> {
    List<OtProcedure> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtProcedure> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
