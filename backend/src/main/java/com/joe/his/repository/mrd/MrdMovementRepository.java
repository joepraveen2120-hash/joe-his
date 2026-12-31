package com.joe.his.repository.mrd;

import com.joe.his.entity.mrd.MrdMovement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MrdMovementRepository extends JpaRepository<MrdMovement, Long> {
    List<MrdMovement> findByFileIdOrderByIdDesc(Long fileId);
    List<MrdMovement> findByReturnedAtIsNullOrderById();
}
