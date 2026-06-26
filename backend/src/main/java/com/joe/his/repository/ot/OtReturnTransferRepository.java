package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtReturnTransfer;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtReturnTransferRepository extends JpaRepository<OtReturnTransfer, Long> {
    List<OtReturnTransfer> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtReturnTransfer> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
