package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtBooking;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtBookingRepository extends JpaRepository<OtBooking, Long> {
    List<OtBooking> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtBooking> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
