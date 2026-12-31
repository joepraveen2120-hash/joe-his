package com.joe.his.repository.mrd;

import com.joe.his.entity.mrd.MrdCode;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MrdCodeRepository extends JpaRepository<MrdCode, Long> {
    List<MrdCode> findByFileIdOrderByIdAsc(Long fileId);
    List<MrdCode> findByKindOrderById(String kind);
}
