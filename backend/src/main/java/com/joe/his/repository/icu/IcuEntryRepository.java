package com.joe.his.repository.icu;

import com.joe.his.entity.icu.IcuEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.repository.NoRepositoryBean;

import java.util.Collection;
import java.util.List;

/** Shared by every chart section of an ICU stay. */
@NoRepositoryBean
public interface IcuEntryRepository<T extends IcuEntry> extends JpaRepository<T, Long> {
    List<T> findByStayIdOrderByRecordedAtDescIdDesc(Long stayId);
    List<T> findByStayIdInOrderByRecordedAtDescIdDesc(Collection<Long> stayIds);
}
