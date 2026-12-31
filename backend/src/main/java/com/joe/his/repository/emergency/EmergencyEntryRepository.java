package com.joe.his.repository.emergency;

import com.joe.his.entity.emergency.EmergencyEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.NoRepositoryBean;

import java.util.Collection;
import java.util.List;

/** Shared by everything that is written down during a visit. The newest entry comes first. */
@NoRepositoryBean
public interface EmergencyEntryRepository<T extends EmergencyEntry> extends JpaRepository<T, Long> {
    List<T> findByVisitIdOrderByRecordedAtDescIdDesc(Long visitId);
    List<T> findByVisitIdInOrderByRecordedAtDescIdDesc(Collection<Long> visitIds);
}
