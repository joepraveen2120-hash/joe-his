package com.joe.his.repository;

import com.joe.his.entity.master.Ward;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface WardRepository extends JpaRepository<Ward, Long> {
    List<Ward> findByStatusOrderById(String status);
    boolean existsByWardCode(String wardCode);
}
