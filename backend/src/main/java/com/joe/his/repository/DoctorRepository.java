package com.joe.his.repository;

import com.joe.his.entity.master.Doctor;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface DoctorRepository extends JpaRepository<Doctor, Long> {
    List<Doctor> findByDepartmentId(Long departmentId);
    List<Doctor> findByStatus(String status);
    List<Doctor> findBySpecializationContainingIgnoreCaseAndStatus(String specialization, String status);
}
