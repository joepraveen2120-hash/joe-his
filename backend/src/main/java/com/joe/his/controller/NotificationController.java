package com.joe.his.controller;

import com.joe.his.entity.Notification;
import com.joe.his.repository.NotificationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationRepository notifRepo;

    @GetMapping
    public List<Notification> getForUser(@RequestParam Long userId) {
        return notifRepo.findByRecipientUserIdOrderByCreatedAtDesc(userId);
    }

    @GetMapping("/unread-count")
    public Map<String, Long> unreadCount(@RequestParam Long userId) {
        return Map.of("count", notifRepo.countByRecipientUserIdAndReadFalse(userId));
    }

    @PostMapping("/{id}/read")
    public ResponseEntity<?> markRead(@PathVariable Long id) {
        return notifRepo.findById(id).map(n -> {
            n.setRead(true);
            return ResponseEntity.ok(notifRepo.save(n));
        }).orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/mark-all-read")
    public ResponseEntity<?> markAllRead(@RequestParam Long userId) {
        List<Notification> list = notifRepo.findByRecipientUserIdOrderByCreatedAtDesc(userId);
        list.forEach(n -> n.setRead(true));
        notifRepo.saveAll(list);
        return ResponseEntity.ok(Map.of("marked", list.size()));
    }
}
