package com.joe.his.repository.ipd;

import com.joe.his.entity.ipd.ProgressNote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProgressNoteRepository extends JpaRepository<ProgressNote, Long> {
    List<ProgressNote> findByAdmissionIdOrderByNoteAtDescIdDesc(Long admissionId);
    List<ProgressNote> findByAdmissionIdAndNoteTypeOrderById(Long admissionId, String noteType);
}
