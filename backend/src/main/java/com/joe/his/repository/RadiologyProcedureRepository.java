package com.joe.his.repository;

import com.joe.his.entity.radiology.RadiologyProcedure;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface RadiologyProcedureRepository extends JpaRepository<RadiologyProcedure, Long> {
    List<RadiologyProcedure> findAllByOrderByModalityAscProcedureNameAsc();
    List<RadiologyProcedure> findByModalityIgnoreCaseAndStatusOrderByProcedureNameAsc(String modality, RadiologyProcedure.Status status);
    List<RadiologyProcedure> findByStatusOrderByModalityAscProcedureNameAsc(RadiologyProcedure.Status status);
    Optional<RadiologyProcedure> findByProcedureCode(String procedureCode);
    boolean existsByProcedureCode(String procedureCode);
}
