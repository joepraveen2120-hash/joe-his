package com.joe.his.repository.insurance;

import com.joe.his.entity.insurance.InsuranceDocument;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InsuranceDocumentRepository extends JpaRepository<InsuranceDocument, Long> {
    List<InsuranceDocument> findByInsuranceCaseIdOrderByIdAsc(Long caseId);
}
