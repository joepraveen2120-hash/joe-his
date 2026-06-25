package com.joe.his.repository.nursing;

import com.joe.his.entity.nursing.FluidIntakeOutput;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface FluidIntakeOutputRepository extends JpaRepository<FluidIntakeOutput, Long> {
    List<FluidIntakeOutput> findByAdmissionIdOrderByRecordedDateTimeDesc(Long admissionId);
    List<FluidIntakeOutput> findByAdmissionIdAndIoTypeOrderByRecordedDateTimeDesc(Long admissionId, String ioType);
}
