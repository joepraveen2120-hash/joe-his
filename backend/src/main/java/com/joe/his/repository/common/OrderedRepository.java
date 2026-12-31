package com.joe.his.repository.common;

import jakarta.persistence.EntityManager;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.repository.support.JpaEntityInformation;
import org.springframework.data.jpa.repository.support.SimpleJpaRepository;

import java.util.List;

/**
 * What every repository can do without a query of its own. {@code findAll()} gives the rows in the order in which they were entered.
 * Without an order the database gives them as they are stored, and a row that was just changed moves to the end of the list.
 */
public class OrderedRepository<T, ID> extends SimpleJpaRepository<T, ID> {

    private final Sort entered;

    public OrderedRepository(JpaEntityInformation<T, ?> entity, EntityManager em) {
        super(entity, em);
        entered = entity.hasCompositeId() || entity.getIdAttribute() == null ? Sort.unsorted() : Sort.by(entity.getIdAttribute().getName());
    }

    @Override
    public List<T> findAll() {
        return findAll(entered);
    }
}
