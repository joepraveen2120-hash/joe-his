package com.joe.his.repository.common;

import com.joe.his.entity.common.ActivityLog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ActivityLogRepository extends JpaRepository<ActivityLog, Long> {
    List<ActivityLog> findByModuleAndRecordIdOrderByPerformedAtDescIdDesc(String module, Long recordId);
}
