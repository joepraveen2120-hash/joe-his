package com.joe.his.repository;

import com.joe.his.entity.pharmacy.Medicine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface MedicineRepository extends JpaRepository<Medicine, Long> {
    List<Medicine> findByStatusOrderById(String status);
    boolean existsByMedicineCode(String medicineCode);
    @Query("SELECT m.medicineCode FROM Medicine m")
    List<String> findAllCodes();
    java.util.Optional<Medicine> findByMedicineCode(String medicineCode);
}
