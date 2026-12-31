package com.joe.his.repository.lab;

import com.joe.his.entity.lab.LabControlRun;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface LabControlRunRepository extends JpaRepository<LabControlRun, Long> {
    List<LabControlRun> findByMeasuredAtGreaterThanEqualOrderByMeasuredAtAscIdAsc(LocalDateTime from);
    /** The newest runs first. */
    List<LabControlRun> findTop20ByControlIdOrderByMeasuredAtDescIdDesc(Long controlId);
    Optional<LabControlRun> findFirstByControlIdAndMeasuredAtBetweenOrderByMeasuredAtDescIdDesc(Long controlId, LocalDateTime from, LocalDateTime to);
    /** The last run of every control. Two of the same minute can both be there, the later one last. */
    @Query("SELECT r FROM LabControlRun r WHERE r.measuredAt = (SELECT MAX(x.measuredAt) FROM LabControlRun x WHERE x.control = r.control) ORDER BY r.id")
    List<LabControlRun> findLatest();
    boolean existsByControlId(Long controlId);
}
