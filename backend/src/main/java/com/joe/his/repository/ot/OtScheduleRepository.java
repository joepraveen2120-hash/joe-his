package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
public interface OtScheduleRepository extends JpaRepository<OtSchedule, Long> {
    List<OtSchedule> findAllByOrderByCreatedDateDesc();
    List<OtSchedule> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtSchedule> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    List<OtSchedule> findByAdmissionIdInOrderById(Collection<Long> admissionIds);
    List<OtSchedule> findByScheduledDateBetweenOrderById(LocalDate from, LocalDate to);
}
