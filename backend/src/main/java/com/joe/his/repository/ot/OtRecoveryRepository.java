package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtRecovery;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface OtRecoveryRepository extends JpaRepository<OtRecovery, Long> {
    List<OtRecovery> findByAdmissionIdOrderByRecordedAtDescIdDesc(Long admissionId);
}
