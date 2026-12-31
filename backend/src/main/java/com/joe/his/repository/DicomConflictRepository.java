package com.joe.his.repository;

import com.joe.his.entity.radiology.DicomConflict;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DicomConflictRepository extends JpaRepository<DicomConflict, Long> {
    List<DicomConflict> findByStatusOrderByArrivedAtDescIdDesc(String status);
    List<DicomConflict> findAllByStudyInstanceUidOrderById(String studyInstanceUid);
    Optional<DicomConflict> findFirstByStudyInstanceUidOrderByArrivedAtDesc(String studyInstanceUid);
    boolean existsByStudyInstanceUid(String studyInstanceUid);
    long countByStatus(String status);
}
