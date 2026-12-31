package com.joe.his.service;

import com.joe.his.entity.inventory.GoodsReceiptNote;
import com.joe.his.entity.inventory.StockBatch;
import com.joe.his.repository.inventory.GoodsReceiptNoteRepository;
import com.joe.his.repository.inventory.StockBatchRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/**
 * The list of batches, which warns before goods expire. A delivery writes its goods on it. The quantities say how much of a batch
 * came in: issuing and dispensing do not lower them. The list never changes the stock; {@link Stock} does.
 */
@Service
@RequiredArgsConstructor
@Transactional(propagation = Propagation.MANDATORY)
public class Batches {

    private final StockBatchRepository repo;
    private final GoodsReceiptNoteRepository receipts;
    private final Stock stock;

    /** The batch with the number of these goods when it is only there with another expiry date: one of the two dates is wrong. */
    public Optional<StockBatch> withOtherExpiry(GoodsReceiptNote receipt) {
        if (receipt.getBatchNumber() == null || receipt.getExpiryDate() == null) return Optional.empty();
        List<StockBatch> open = repo.findOpen(receipt.getItem().getId(), receipt.getBatchNumber());
        return open.stream().allMatch(b -> differs(b, receipt)) ? open.stream().findFirst() : Optional.empty();
    }

    /**
     * Writes delivered goods on the list.
     *
     * @param change by how much they changed the stock
     * @param same   the entries that were made for these very goods before their receipt came, if there are any
     */
    public void add(GoodsReceiptNote receipt, int change, List<StockBatch> same) {
        String number = numberOf(receipt);
        if (receipt.getItem() == null || number == null || (change == 0 && same.isEmpty())) return;
        List<StockBatch> known = same.stream().filter(b -> "ACTIVE".equals(b.getStatus())).toList();
        // The receipt was checked against the goods, so its dates count
        for (StockBatch b : known) {
            if (receipt.getExpiryDate() != null) b.setExpiryDate(receipt.getExpiryDate());
            if (receipt.getManufacturingDate() != null) b.setManufacturingDate(receipt.getManufacturingDate());
        }
        StockBatch batch = known.stream().findFirst().or(() -> entryFor(receipt, number)).orElse(null);
        if (batch == null) {
            if (change <= 0) return;
            batch = StockBatch.builder().item(receipt.getItem()).batchNumber(number).quantityAvailable(0).quantityReserved(0).quantityIssued(0).withoutReceipt(0).status("ACTIVE").build();
        }
        if (batch.getExpiryDate() == null) batch.setExpiryDate(receipt.getExpiryDate());
        if (batch.getManufacturingDate() == null) batch.setManufacturingDate(receipt.getManufacturingDate());
        if (batch.getPurchaseCost() == null && receipt.getPurchaseOrder() != null) batch.setPurchaseCost(receipt.getPurchaseOrder().getRate());
        batch.setQuantityAvailable(Math.max(0, (batch.getQuantityAvailable() == null ? 0 : batch.getQuantityAvailable()) + change));
        if (batch.getQuantityAvailable() == 0) batch.setStatus("EXHAUSTED");  // all of it was rejected
        repo.save(batch);
    }

    /** Puts receipts on the list that were saved before deliveries did this themselves. Their goods are in the stock already. @return how many */
    public int addMissing() {
        stock.lock(receipts.findNotOnTheList().stream().map(r -> r.getItem().getItemCode()).distinct().toList());
        List<GoodsReceiptNote> missing = receipts.findNotOnTheList();
        missing.forEach(r -> add(r, r.getAcceptedQuantity(), List.of()));
        return missing.size();
    }

    /** More of a batch that is there already, with the same expiry date or before anybody knew one. */
    private Optional<StockBatch> entryFor(GoodsReceiptNote receipt, String number) {
        List<StockBatch> open = repo.findOpen(receipt.getItem().getId(), number).stream().filter(b -> !differs(b, receipt)).toList();
        return open.stream().filter(b -> b.getExpiryDate() != null).findFirst().or(() -> open.stream().findFirst());
    }

    private static boolean differs(StockBatch batch, GoodsReceiptNote receipt) {
        return batch.getExpiryDate() != null && receipt.getExpiryDate() != null && !batch.getExpiryDate().equals(receipt.getExpiryDate());
    }

    /** Goods with an expiry date but without a batch number stand on the list under the number of their delivery. Goods with neither need no list. */
    private static String numberOf(GoodsReceiptNote receipt) {
        if (receipt.getBatchNumber() != null && !receipt.getBatchNumber().isBlank()) return receipt.getBatchNumber().strip();
        return receipt.getExpiryDate() != null ? receipt.getGrnNumber() : null;
    }
}
