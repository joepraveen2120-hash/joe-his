package com.joe.his.repository.followup;

import com.joe.his.entity.followup.FollowUpContact;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface FollowUpContactRepository extends JpaRepository<FollowUpContact, Long> {
    List<FollowUpContact> findByFollowUpIdOrderByContactedAtDescIdDesc(Long followUpId);
    List<FollowUpContact> findByFollowUpIdInOrderByContactedAtDescIdDesc(Collection<Long> followUpIds);
}
