package com.joe.his.repository.nursing;

import com.joe.his.entity.nursing.NursingObservationNote;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface NursingObservationNoteRepository extends JpaRepository<NursingObservationNote, Long> {
    List<NursingObservationNote> findByAdmissionIdOrderByNoteDateTimeDescIdDesc(Long admissionId);
}
