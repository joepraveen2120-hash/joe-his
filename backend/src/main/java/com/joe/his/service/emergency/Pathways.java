package com.joe.his.service.emergency;

import java.util.List;
import java.util.Optional;

/** Illnesses where minutes count: what has to be done, and the usual goal in minutes after the arrival. */
public final class Pathways {

    public record Step(String key, String name, int minutes) {}

    public record Pathway(String key, String name, List<Step> steps) {}

    public static final List<Pathway> ALL = List.of(
            new Pathway("CHEST_PAIN", "Heart attack", List.of(
                    new Step("ecg", "ECG written and read", 10), new Step("aspirin", "Aspirin given", 15), new Step("troponin", "Blood taken for troponin", 20),
                    new Step("cardiologist", "Cardiologist called", 20), new Step("open", "Vessel opened, or thrombolysis given", 90))),
            new Pathway("STROKE", "Stroke", List.of(
                    new Step("sugar", "Blood sugar measured", 10), new Step("neurologist", "Neurologist called", 15), new Step("scan", "CT of the head done", 25),
                    new Step("read", "CT read", 45), new Step("lysis", "Thrombolysis given, or ruled out", 60))),
            new Pathway("TRAUMA", "Major trauma", List.of(
                    new Step("team", "Trauma team called", 5), new Step("airway", "Airway safe and neck held still", 10), new Step("bleeding", "Bleeding stopped", 10),
                    new Step("lines", "Two wide lines, blood sent for cross-match", 15), new Step("ultrasound", "Ultrasound of chest and abdomen", 20), new Step("next", "CT done, or on the way to the theatre", 60))),
            new Pathway("SEPSIS", "Sepsis", List.of(
                    new Step("lactate", "Lactate measured", 30), new Step("cultures", "Blood cultures taken", 45), new Step("antibiotic", "First antibiotic given", 60),
                    new Step("fluids", "Fluids given, 30 mL for each kg", 180))));

    private Pathways() {}

    public static Optional<Pathway> of(String key) { return ALL.stream().filter(p -> p.key().equals(key)).findFirst(); }
}
