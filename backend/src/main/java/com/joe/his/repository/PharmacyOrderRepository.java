package com.joe.his.repository;

import com.joe.his.entity.pharmacy.PharmacyOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface PharmacyOrderRepository extends JpaRepository<PharmacyOrder, Long> {
    List<PharmacyOrder> findAllByOrderByIdDesc();
    List<PharmacyOrder> findByStatusOrderById(PharmacyOrder.Status status);
    List<PharmacyOrder> findByStatusInOrderById(Collection<PharmacyOrder.Status> statuses);
    long countByStatusIn(Collection<PharmacyOrder.Status> statuses);
    List<PharmacyOrder> findByCreatedDateBetweenOrderById(LocalDateTime from, LocalDateTime to);
    List<PharmacyOrder> findByDispensedAtBetweenOrderById(LocalDateTime from, LocalDateTime to);
    List<PharmacyOrder> findByPatientIdOrderByIdDesc(Long patientId);
    Optional<PharmacyOrder> findByOrderNumber(String orderNumber);
    @Query("SELECT o.id FROM PharmacyOrder o WHERE o.consultationId = :consultationId")
    Optional<Long> findIdByConsultationId(String consultationId);
}
