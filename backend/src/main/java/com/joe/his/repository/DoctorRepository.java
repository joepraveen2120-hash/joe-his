package com.joe.his.repository;

import com.joe.his.entity.master.Doctor;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface DoctorRepository extends JpaRepository<Doctor, Long> {
    List<Doctor> findByDepartmentIdOrderById(Long departmentId);
    List<Doctor> findByStatusOrderById(String status);
    List<Doctor> findBySpecializationContainingIgnoreCaseAndStatusOrderById(String specialization, String status);
}
