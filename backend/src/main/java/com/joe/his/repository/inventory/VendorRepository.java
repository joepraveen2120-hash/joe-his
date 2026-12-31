package com.joe.his.repository.inventory;

import com.joe.his.entity.inventory.Vendor;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface VendorRepository extends JpaRepository<Vendor, Long> {
    List<Vendor> findByStatusOrderById(String status);
    boolean existsByVendorCode(String vendorCode);
}
