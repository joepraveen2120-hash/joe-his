package com.joe.his.entity.master;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

@Entity
@Table(name = "wards")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor @Builder
public class Ward extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 20)
    private String wardCode;

    @Column(nullable = false, length = 100)
    private String wardName;

    @Column(length = 50)
    private String wardType;

    @Column(length = 20)
    private String floor;

    private Integer capacity;

    @Column(nullable = false)
    private String status = "ACTIVE";
}
