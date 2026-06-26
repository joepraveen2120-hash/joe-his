package com.joe.his.entity.ot;

import com.joe.his.entity.BaseEntity;
import com.joe.his.entity.adt.Admission;
import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity @Table(name = "ot_bookings")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class OtBooking extends BaseEntity {

    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "admission_id", nullable = false)
    private Admission admission;

    @Column(length = 50)
    private String otRoom;

    @Column(length = 20)
    private String tableNumber;

    private LocalDateTime startTime;
    private LocalDateTime endTime;

    @Column(length = 100)
    private String bookedBy;

    @Column(length = 30)
    private String status; // BOOKED, CONFIRMED, WAITING, CANCELLED, COMPLETED

    @Column(columnDefinition = "TEXT")
    private String remarks;
}
