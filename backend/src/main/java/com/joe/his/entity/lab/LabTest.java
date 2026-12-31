package com.joe.his.entity.lab;

import com.joe.his.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.Fetch;
import org.hibernate.annotations.FetchMode;

import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;

/** One test of the catalogue: the sample it needs, what is measured, what is normal and what is dangerous. Orders name it by its name. */
@Entity
@Table(name = "lab_tests")
@Getter @Setter @NoArgsConstructor
public class LabTest extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false, length = 100)
    private String name;

    @Column(nullable = false, length = 100)
    private String kind;            // Haematology, Biochemistry, Microbiology…

    @Column(length = 50)
    private String sampleType;

    /** For a result in words: what is expected, like "No growth". */
    @Column(length = 200)
    private String expected;

    /** The time limit of this test whatever the priority. Empty: the limit of the priority. */
    private Integer limitMinutes;

    /** The measured values. Empty for a result in words. */
    @ElementCollection(fetch = FetchType.EAGER)
    @Fetch(FetchMode.SUBSELECT)
    @CollectionTable(name = "lab_test_parts", joinColumns = @JoinColumn(name = "test_id"))
    @OrderColumn(name = "line_no")
    private List<LabTestPart> parts = new ArrayList<>();

    /** Names that older orders use for the same test. */
    @ElementCollection(fetch = FetchType.EAGER)
    @Fetch(FetchMode.SUBSELECT)
    @CollectionTable(name = "lab_test_old_names", joinColumns = @JoinColumn(name = "test_id"))
    @Column(name = "old_name", length = 100)
    private Set<String> oldNames = new TreeSet<>();
}
