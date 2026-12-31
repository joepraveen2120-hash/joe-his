package com.joe.his.repository;

import com.joe.his.entity.master.Service;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ServiceRepository extends JpaRepository<Service, Long> {
    List<Service> findByStatusOrderById(String status);
    boolean existsByServiceCode(String serviceCode);
}
