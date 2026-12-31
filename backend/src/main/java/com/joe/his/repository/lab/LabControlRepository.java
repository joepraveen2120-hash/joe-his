package com.joe.his.repository.lab;

import com.joe.his.entity.lab.LabControl;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LabControlRepository extends JpaRepository<LabControl, Long> {
    List<LabControl> findAllByOrderByAnalyteAscLevelAscIdDesc();
    List<LabControl> findByActiveTrueOrderById();
}
