package com.joe.his.repository.icu;

import com.joe.his.entity.icu.IcuStay;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface IcuStayRepository extends JpaRepository<IcuStay, Long> {
    List<IcuStay> findAllByOrderByIdDesc();
    List<IcuStay> findByStatus(String status);
    List<IcuStay> findByAdmissionIdOrderByIdDesc(Long admissionId);
}
