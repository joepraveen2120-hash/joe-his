package com.joe.his.service;

import com.joe.his.entity.Notification;
import com.joe.his.entity.master.Department;
import com.joe.his.entity.master.Doctor;
import com.joe.his.entity.user.AppUser;
import com.joe.his.repository.AppUserRepository;
import com.joe.his.repository.NotificationRepository;
import com.joe.his.security.PermissionGuard;
import com.joe.his.util.HisClock;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

/** Tells the next department in the workflow that something is waiting for them. */
@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepo;
    private final AppUserRepository userRepo;
    private final PermissionGuard perm;

    /** @param module bell link target, e.g. "DISCHARGE" or "ICU" with the id of that record, "EMR" with the id of the patient */
    public void notifyRoles(String module, String type, String message, Long linkId, AppUser.Role... roles) {
        for (AppUser.Role role : roles) send(module, type, message, linkId, userRepo.findByRoleOrderById(role));
    }

    /** Tells the doctor concerned. Without a login of their own the message goes to the department, and failing that to every doctor. */
    public void notifyDoctors(String module, String type, String message, Long linkId, Doctor doctor, Department department) {
        List<AppUser> all = userRepo.findByRoleOrderById(AppUser.Role.DOCTOR).stream().filter(u -> "ACTIVE".equals(u.getStatus())).toList();
        List<AppUser> to = doctor == null ? List.of() : all.stream().filter(u -> PermissionGuard.isLoginOf(u, doctor)).toList();
        if (to.isEmpty() && department != null)
            to = all.stream().filter(u -> u.getDepartment() != null && u.getDepartment().getId().equals(department.getId())).toList();
        send(module, type, message, linkId, to.isEmpty() ? all : to);
    }

    private void send(String module, String type, String message, Long linkId, List<AppUser> recipients) {
        Long self = perm.currentUser().map(AppUser::getId).orElse(null);
        String text = message.length() > 300 ? message.substring(0, 297) + "..." : message;
        for (AppUser u : recipients)
            if ("ACTIVE".equals(u.getStatus()) && !u.getId().equals(self))
                notificationRepo.save(Notification.builder()
                        .recipientUserId(u.getId()).type(type).message(text)
                        .linkType(module).linkId(linkId).createdAt(HisClock.now()).build());
    }
}
