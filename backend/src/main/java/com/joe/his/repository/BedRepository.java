package com.joe.his.repository;

import com.joe.his.entity.master.Bed;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BedRepository extends JpaRepository<Bed, Long> {
    List<Bed> findByStatusOrderById(String status);
    List<Bed> findByWardIdOrderById(Long wardId);
    boolean existsByWardIdAndBedNumberIgnoreCase(Long wardId, String bedNumber);
    boolean existsByBedNumberStartingWithAndWardIdNot(String start, Long wardId);
}
