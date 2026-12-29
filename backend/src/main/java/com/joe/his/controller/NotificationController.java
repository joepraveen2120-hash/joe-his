package com.joe.his.controller;

import com.joe.his.entity.Notification;
import com.joe.his.repository.NotificationRepository;
import com.joe.his.security.PermissionGuard;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
@PreAuthorize("@perm.signedIn()")
public class NotificationController {

    private final NotificationRepository notifRepo;
    private final PermissionGuard perm;

    @GetMapping
    public List<Notification> getMine() {
        return notifRepo.findByRecipientUserIdOrderByCreatedAtDesc(perm.currentId());
    }

    @GetMapping("/unread-count")
    public Map<String, Long> unreadCount() {
        return Map.of("count", notifRepo.countByRecipientUserIdAndReadFalse(perm.currentId()));
    }

    @PostMapping("/{id}/read")
    public ResponseEntity<?> markRead(@PathVariable Long id) {
        Long me = perm.currentId();
        return notifRepo.findById(id).filter(n -> me.equals(n.getRecipientUserId())).map(n -> {
            n.setRead(true);
            return ResponseEntity.ok(notifRepo.save(n));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/mark-all-read")
    public ResponseEntity<?> markAllRead() {
        List<Notification> list = notifRepo.findByRecipientUserIdOrderByCreatedAtDesc(perm.currentId());
        list.forEach(n -> n.setRead(true));
        notifRepo.saveAll(list);
        return ResponseEntity.ok(Map.of("marked", list.size()));
    }
}
