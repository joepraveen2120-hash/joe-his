package com.joe.his.config;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Column changes that ddl-auto=update cannot make: it adds columns but never widens one. Safe to run on every start. */
@Component
@Order(0)
@RequiredArgsConstructor
public class SchemaUpgrade implements ApplicationRunner {

    private final JdbcTemplate jdbc;

    @Override
    public void run(ApplicationArguments args) {
        // Was varchar(20): discharging with a longer diagnosis failed
        jdbc.execute("ALTER TABLE admissions ALTER COLUMN final_diagnosis TYPE TEXT");
        // Batches entered before this column existed: in the stock without a receipt, unless goods of the same batch were received
        jdbc.execute("""
                UPDATE stock_batches b SET without_receipt = CASE WHEN EXISTS (SELECT 1 FROM goods_receipt_notes g WHERE g.item_id = b.item_id
                    AND UPPER(TRIM(g.batch_number)) = UPPER(TRIM(b.batch_number)) AND g.accepted_quantity > 0) THEN 0 ELSE COALESCE(b.quantity_available, 0) END
                WHERE b.without_receipt IS NULL""");
    }
}
