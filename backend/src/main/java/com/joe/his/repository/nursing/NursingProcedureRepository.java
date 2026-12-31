package com.joe.his.repository.nursing;

import com.joe.his.entity.nursing.NursingProcedure;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface NursingProcedureRepository extends JpaRepository<NursingProcedure, Long> {
    List<NursingProcedure> findByAdmissionIdOrderByProcedureDateTimeDescIdDesc(Long admissionId);
}
