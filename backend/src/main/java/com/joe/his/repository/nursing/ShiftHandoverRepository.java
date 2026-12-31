package com.joe.his.repository.nursing;

import com.joe.his.entity.nursing.ShiftHandover;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ShiftHandoverRepository extends JpaRepository<ShiftHandover, Long> {
    List<ShiftHandover> findByAdmissionIdOrderByHandoverDateTimeDescIdDesc(Long admissionId);
}
