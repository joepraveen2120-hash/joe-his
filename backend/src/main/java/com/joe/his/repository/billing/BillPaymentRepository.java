package com.joe.his.repository.billing;

import com.joe.his.entity.billing.BillPayment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface BillPaymentRepository extends JpaRepository<BillPayment, Long> {

    List<BillPayment> findByBillIdOrderByIdAsc(Long billId);

    @Query("SELECT p FROM BillPayment p JOIN FETCH p.bill WHERE p.paidAt BETWEEN :from AND :to ORDER BY p.paidAt DESC, p.id DESC")
    List<BillPayment> findBetween(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);
}
