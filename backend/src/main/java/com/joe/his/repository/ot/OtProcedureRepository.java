package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtProcedure;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
public interface OtProcedureRepository extends JpaRepository<OtProcedure, Long> {
    List<OtProcedure> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    List<OtProcedure> findByAdmissionIdInAndStartTimeIsNotNullOrderById(Collection<Long> admissionIds);
    List<OtProcedure> findByStartTimeBetweenOrderByStartTimeAscIdAsc(LocalDateTime from, LocalDateTime to);
    Optional<OtProcedure> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
