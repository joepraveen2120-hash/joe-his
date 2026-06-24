package com.joe.his.repository;

import com.joe.his.entity.pharmacy.PharmacyOrder;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PharmacyOrderRepository extends JpaRepository<PharmacyOrder, Long> {
    List<PharmacyOrder> findAllByOrderByIdDesc();
    List<PharmacyOrder> findByStatus(PharmacyOrder.Status status);
    List<PharmacyOrder> findByCreatedDateBetween(LocalDateTime from, LocalDateTime to);
    List<PharmacyOrder> findByPatientIdOrderByIdDesc(Long patientId);
    Optional<PharmacyOrder> findByConsultationId(String consultationId);
}
