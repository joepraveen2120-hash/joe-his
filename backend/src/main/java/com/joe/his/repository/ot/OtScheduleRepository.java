package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtSchedule;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtScheduleRepository extends JpaRepository<OtSchedule, Long> {
    List<OtSchedule> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtSchedule> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    List<OtSchedule> findByOtRoomAndScheduledDate(String otRoom, java.time.LocalDate scheduledDate);
    List<OtSchedule> findByScheduledDate(java.time.LocalDate scheduledDate);
}
