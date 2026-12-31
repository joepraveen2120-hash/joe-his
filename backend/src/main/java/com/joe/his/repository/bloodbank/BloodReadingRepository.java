package com.joe.his.repository.bloodbank;

import com.joe.his.entity.bloodbank.BloodReading;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface BloodReadingRepository extends JpaRepository<BloodReading, Long> {
    List<BloodReading> findByMatchIdInOrderByRecordedAtAscIdAsc(Collection<Long> matchIds);
}
