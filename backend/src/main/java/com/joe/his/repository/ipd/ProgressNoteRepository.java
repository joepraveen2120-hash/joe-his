package com.joe.his.repository.ipd;

import com.joe.his.entity.ipd.ProgressNote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ProgressNoteRepository extends JpaRepository<ProgressNote, Long> {
    List<ProgressNote> findByAdmissionIdOrderByNoteAtDesc(Long admissionId);
    List<ProgressNote> findByAdmissionIdAndNoteType(Long admissionId, String noteType);
}
