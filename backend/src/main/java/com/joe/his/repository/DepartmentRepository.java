package com.joe.his.repository;

import com.joe.his.entity.master.Department;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface DepartmentRepository extends JpaRepository<Department, Long> {
    List<Department> findByStatusOrderById(String status);
    boolean existsByCode(String code);
}
