package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtPatientShift;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtPatientShiftRepository extends JpaRepository<OtPatientShift, Long> {
    List<OtPatientShift> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtPatientShift> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
