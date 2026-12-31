package com.joe.his.entity.common;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** A change of the data that the app makes once for a database, and never again. */
@Entity
@Table(name = "completed_steps")
@Getter @Setter @NoArgsConstructor @AllArgsConstructor
public class CompletedStep {

    @Id
    @Column(length = 100)
    private String name;

    @Column(nullable = false)
    private LocalDateTime doneAt;
}
