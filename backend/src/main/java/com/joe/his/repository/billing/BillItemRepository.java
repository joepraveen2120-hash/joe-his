package com.joe.his.repository.billing;

import com.joe.his.entity.billing.BillItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Set;

public interface BillItemRepository extends JpaRepository<BillItem, Long> {

    /** "TYPE:id" of every charge of this patient already on a live bill other than the given one (use 0 for none). */
    @Query("SELECT CONCAT(i.sourceType, ':', i.sourceId) FROM BillItem i " +
           "WHERE i.bill.patient.id = :patientId AND i.bill.id <> :exceptBillId " +
           "AND i.bill.status <> 'CANCELLED' AND i.sourceId IS NOT NULL")
    Set<String> findBilledKeys(@Param("patientId") Long patientId, @Param("exceptBillId") Long exceptBillId);

    /** Active charges on live bills in a period, grouped by category: [category, amount]. */
    @Query("SELECT COALESCE(i.serviceCategory, 'Other'), SUM(i.netAmount) FROM BillItem i " +
           "WHERE i.active = true AND i.bill.status <> 'CANCELLED' AND i.serviceDate BETWEEN :from AND :to " +
           "GROUP BY COALESCE(i.serviceCategory, 'Other') ORDER BY SUM(i.netAmount) DESC, COALESCE(i.serviceCategory, 'Other')")
    List<Object[]> sumByCategory(@Param("from") java.time.LocalDate from, @Param("to") java.time.LocalDate to);

    @Query("SELECT COALESCE(i.department, 'General'), SUM(i.netAmount) FROM BillItem i " +
           "WHERE i.active = true AND i.bill.status <> 'CANCELLED' AND i.serviceDate BETWEEN :from AND :to " +
           "GROUP BY COALESCE(i.department, 'General') ORDER BY SUM(i.netAmount) DESC, COALESCE(i.department, 'General')")
    List<Object[]> sumByDepartment(@Param("from") java.time.LocalDate from, @Param("to") java.time.LocalDate to);
}
