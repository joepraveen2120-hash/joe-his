package com.joe.his.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "notifications")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Notification {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // recipient user id (AppUser.id)
    @Column(nullable = false)
    private Long recipientUserId;

    @Column(nullable = false, length = 50)
    private String type; // LAB_RESULT_VERIFIED, etc.

    @Column(nullable = false, length = 300)
    private String message;

    // link data to navigate on click
    @Column(length = 100)
    private String linkType;   // e.g. "LAB_ORDER"

    private Long linkId;       // e.g. lab order id

    @Column(nullable = false)
    @Builder.Default
    private boolean read = false;

    @Column(nullable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();
}
