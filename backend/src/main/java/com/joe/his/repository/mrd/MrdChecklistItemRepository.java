package com.joe.his.repository.mrd;

import com.joe.his.entity.mrd.MrdChecklistItem;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MrdChecklistItemRepository extends JpaRepository<MrdChecklistItem, Long> {
    List<MrdChecklistItem> findByFileIdOrderByIdAsc(Long fileId);
    List<MrdChecklistItem> findByStatusOrderById(String status);
}
