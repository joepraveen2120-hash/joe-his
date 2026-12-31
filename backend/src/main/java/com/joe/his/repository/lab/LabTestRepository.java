package com.joe.his.repository.lab;

import com.joe.his.entity.lab.LabTest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LabTestRepository extends JpaRepository<LabTest, Long> {
    List<LabTest> findAllByOrderByIdAsc();
}
