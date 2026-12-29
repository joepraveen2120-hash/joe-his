package com.joe.his.service;

import com.joe.his.entity.common.ActivityLog;
import com.joe.his.repository.common.ActivityLogRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ActivityService {

    private final ActivityLogRepository repo;
    private final PermissionGuard perm;

    public void log(String module, Long recordId, String action, String details) {
        repo.save(ActivityLog.builder()
                .module(module).recordId(recordId).action(action).details(details)
                .performedBy(perm.currentName()).performedAt(HisClock.now()).build());
    }

    public List<ActivityLog> timeline(String module, Long recordId) {
        return repo.findByModuleAndRecordIdOrderByPerformedAtDescIdDesc(module, recordId);
    }
}
