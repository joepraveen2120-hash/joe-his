package com.joe.his.repository;

import com.joe.his.entity.pharmacy.Medicine;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MedicineRepository extends JpaRepository<Medicine, Long> {
    List<Medicine> findByStatus(String status);
    boolean existsByMedicineCode(String medicineCode);
    java.util.Optional<Medicine> findByMedicineCode(String medicineCode);
}
