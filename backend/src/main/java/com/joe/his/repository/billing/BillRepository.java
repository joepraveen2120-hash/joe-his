package com.joe.his.repository.billing;

import com.joe.his.entity.billing.Bill;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface BillRepository extends JpaRepository<Bill, Long> {

    @Query("SELECT b.patient.id FROM Bill b WHERE b.id = :id")
    Optional<Long> findPatientId(@Param("id") Long id);

    @Query("SELECT b FROM Bill b WHERE b.admission.id = :admissionId AND b.status <> 'CANCELLED' ORDER BY b.id DESC")
    List<Bill> findLiveByAdmission(@Param("admissionId") Long admissionId);

    @Query("SELECT b FROM Bill b WHERE b.patient.id = :patientId AND b.status <> 'CANCELLED' ORDER BY b.id DESC")
    List<Bill> findLiveByPatient(@Param("patientId") Long patientId);

    @Query("SELECT b FROM Bill b WHERE b.billDate BETWEEN :from AND :to ORDER BY b.id DESC")
    List<Bill> findBetween(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);

    @Query("SELECT b FROM Bill b WHERE b.appointment.id IN :appointmentIds AND b.status <> 'CANCELLED' ORDER BY b.id DESC")
    List<Bill> findLiveByAppointments(@Param("appointmentIds") Collection<Long> appointmentIds);

    /** Inpatient bills with money due from, or owed to, the patient, and bills left open after the patient went home. */
    @Query("SELECT b FROM Bill b JOIN b.admission a WHERE b.status <> 'CANCELLED' " +
           "AND ((b.stage = 'FINALIZED' AND b.patientBalance <> 0) OR (b.stage = 'OPEN' AND a.dischargeDate IS NOT NULL)) ORDER BY b.id DESC")
    List<Bill> findInpatientDues();

    @Query("SELECT b FROM Bill b WHERE b.status IN ('PENDING','PARTIAL') ORDER BY b.id DESC")
    List<Bill> findUnsettled();
}
