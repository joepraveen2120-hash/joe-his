package com.joe.his.repository;

import com.joe.his.entity.patient.Patient;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface PatientRepository extends JpaRepository<Patient, Long> {
    Optional<Patient> findByMrn(String mrn);
    boolean existsByMrn(String mrn);

    @Query("SELECT COUNT(p) FROM Patient p WHERE p.createdDate >= :start AND p.createdDate < :end")
    long countRegisteredBetween(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Query("SELECT p FROM Patient p WHERE " +
           "LOWER(p.firstName) LIKE LOWER(CONCAT('%',:q,'%')) OR " +
           "LOWER(p.lastName)  LIKE LOWER(CONCAT('%',:q,'%')) OR " +
           "LOWER(CONCAT(p.firstName, ' ', COALESCE(p.lastName, ''))) LIKE LOWER(CONCAT('%',:q,'%')) OR " +
           "p.phone LIKE CONCAT('%',:q,'%') OR p.mrn LIKE CONCAT('%',:q,'%') ORDER BY p.id")
    List<Patient> search(String q);
}
