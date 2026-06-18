package com.joe.his.repository;

import com.joe.his.entity.master.Bed;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BedRepository extends JpaRepository<Bed, Long> {
    List<Bed> findByStatus(String status);
    List<Bed> findByWardId(Long wardId);
}
