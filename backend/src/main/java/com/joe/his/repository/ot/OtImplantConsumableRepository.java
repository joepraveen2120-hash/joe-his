package com.joe.his.repository.ot;
import com.joe.his.entity.ot.OtImplantConsumable;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
public interface OtImplantConsumableRepository extends JpaRepository<OtImplantConsumable, Long> {
    List<OtImplantConsumable> findByAdmissionIdOrderByCreatedDateDesc(Long admissionId);
}
