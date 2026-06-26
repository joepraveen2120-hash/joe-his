package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtOperativeNote;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
public interface OtOperativeNoteRepository extends JpaRepository<OtOperativeNote, Long> {
    List<OtOperativeNote> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
    Optional<OtOperativeNote> findTopByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
