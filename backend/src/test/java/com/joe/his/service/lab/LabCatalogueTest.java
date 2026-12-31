package com.joe.his.service.lab;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.joe.his.entity.lab.LabLimits;
import com.joe.his.entity.lab.LabOrder;
import com.joe.his.entity.lab.LabTest;
import com.joe.his.entity.lab.LabTestPart;
import com.joe.his.repository.LabOrderRepository;
import com.joe.his.repository.lab.LabLimitsRepository;
import com.joe.his.repository.lab.LabTestRepository;
import com.joe.his.service.ActivityService;
import com.joe.his.util.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.util.*;
import java.util.function.ToIntFunction;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** The catalogue decides what is normal and what is dangerous, so it takes nothing that the pages could read wrong. */
class LabCatalogueTest {

    private final LabTestRepository tests = mock(LabTestRepository.class);
    private final LabLimitsRepository limits = mock(LabLimitsRepository.class);
    private final LabOrderRepository orders = mock(LabOrderRepository.class);
    private final ActivityService activity = mock(ActivityService.class);
    private final LabCatalogue catalogue = new LabCatalogue(tests, limits, orders, activity, new ObjectMapper());
    private LabTest kidney;

    @BeforeEach
    void aCatalogueWithOneTest() {
        kidney = new LabTest();
        kidney.setId(3L);
        kidney.setName("KFT Panel");
        kidney.setKind("Renal Function");
        kidney.setParts(new ArrayList<>(List.of(part("K", "Potassium", "3.5-5.0", 2.5, 6.0), part("Na", "Sodium", "135-145", 120.0, 160.0))));
        kidney.setOldNames(new TreeSet<>(Set.of("Renal Function Tests")));
        when(tests.findAllByOrderByIdAsc()).thenReturn(List.of(kidney));
        when(tests.findById(3L)).thenReturn(Optional.of(kidney));
        when(tests.save(any())).thenAnswer(call -> { LabTest t = call.getArgument(0); if (t.getId() == null) t.setId(9L); return t; });
        when(limits.save(any())).thenAnswer(call -> call.getArgument(0));
    }

    @Test
    void aChangedLimitIsWrittenDownWithTheOldOne() {
        catalogue.update(3L, form("KFT Panel", null, part("K", "Potassium", "3.5-5.1", 2.8, 6.0), part("Na", "Sodium", "135-145", 120.0, 160.0)));
        verify(activity).log(eq(LabCatalogue.TESTS), eq(3L), eq("Changed"), eq("Potassium normal: 3.5-5.0 → 3.5-5.1; Potassium critical below: 2.5 → 2.8"));
        clearInvocations(activity);
        catalogue.update(3L, form("KFT Panel", null, part("K", "Potassium", "3.5-5.1", 2.8, 6.0), part("Na", "Sodium", "135-145", 120.0, 160.0)));
        verifyNoInteractions(activity);
    }

    @Test
    void anOrderHasTheTimeOfItsTestOtherwiseThatOfItsPriority() {
        when(limits.findById(LabLimits.ONLY)).thenReturn(Optional.empty());
        ToIntFunction<LabOrder> minutes = catalogue.minutes();
        assertEquals(60, minutes.applyAsInt(order("KFT Panel", "Renal Function", "STAT")));
        assertEquals(24 * 60, minutes.applyAsInt(order("Something else", "Other", null)));
        assertEquals(3 * 24 * 60, minutes.applyAsInt(order("Wound swab", "Microbiology", "STAT")), "A culture that nobody has put into the catalogue");
        kidney.setLimitMinutes(90);
        assertEquals(90, catalogue.minutes().applyAsInt(order("renal function tests", "Renal Function", "ROUTINE")), "Also under its old name");
    }

    @Test
    void aWrittenResultNamesEveryValueWithItsUnit() {
        assertEquals("Potassium 5.0 mmol/L, Sodium 133 mmol/L", read("KFT Panel", "K 5.0, Na 133", ""));
        assertEquals("Sodium 133 mmol/L", read("renal function tests", "na: 133", null), "Also under its old name");
        assertEquals("K 5.0, Na 133, haemolysed", read("KFT Panel", "K 5.0, Na 133, haemolysed", null), "Words stay as they were written");
        assertEquals("K 5.0, Mg 2.1", read("KFT Panel", "K 5.0, Mg 2.1", null), "One value that the catalogue does not know");
        assertEquals("72 ×10³/µL", read("Platelet Count", "72", "×10³/µL"));
        assertEquals("5.6%", read("HbA1c", "5.6", "%"));
        assertEquals("No growth", read("Blood Culture", " No growth ", " "));
        assertEquals("", read("KFT Panel", null, "mg/dL"));
    }

    private String read(String test, String result, String unit) { return catalogue.written().apply(LabOrder.builder().testName(test).result(result).unit(unit).build()); }

    private static LabOrder order(String test, String category, String priority) { return LabOrder.builder().testName(test).testCategory(category).priority(priority).build(); }

    @Test
    void aNameThatOrdersUseStays() {
        when(orders.existsByTestName("KFT Panel")).thenReturn(true);
        assertTrue(refusal(() -> catalogue.update(3L, form("Kidney panel", "Normal"))).startsWith("Orders were written for \"KFT Panel\""));
        when(orders.existsByTestName("KFT Panel")).thenReturn(false);
        assertEquals("Kidney panel", catalogue.update(3L, form("Kidney panel", "Normal")).getName());
    }

    @Test
    void oneNumberWithoutUnitAndRangeIsStillANumber() {
        LabTest zinc = catalogue.create(form("Zinc", null, new LabTestPart()));
        assertEquals("Zinc", zinc.getParts().get(0).getName());
    }

    @Test
    void aNameIsThereOnlyOnceAlsoAsAnOldOne() {
        assertEquals("There is already a test with this name: KFT Panel.", refusal(() -> catalogue.create(form("kft panel", "Normal"))));
        assertEquals("There is already a test with this name: KFT Panel.", refusal(() -> catalogue.create(form("Renal function tests", "Normal"))));
        assertEquals(9L, catalogue.create(form("Ammonia", null, part(null, null, "15-45", null, 150.0))).getId());
        verify(activity).log(eq(LabCatalogue.TESTS), eq(9L), eq("Added to the catalogue"), contains("Ammonia normal: 15-45; Ammonia critical above: 150"));
    }

    @Test
    void onlyRangesThatThePagesCanRead() {
        for (String good : List.of("3.5-5.0", "0-15", "< 200", "> 40", "M 13-17, F 12-15", "M 0.7-1.3, F < 1.1")) assertTrue(LabCatalogue.isRange(good), good);
        for (String bad : List.of("5.0-3.5", "3.5", "3,5-5", "<200", "M 13-17", "M 17-13, F 12-15", "M 13-17 | F 12-15", "Negative", "-3-5")) assertFalse(LabCatalogue.isRange(bad), bad);
        assertTrue(refusal(() -> catalogue.create(form("Ammonia", null, part(null, null, "up to 45", null, null)))).startsWith("The normal range of the value is not right."));
    }

    @Test
    void whatWouldMakeAPanelUnreadableIsRefused() {
        assertEquals("Enter what is measured, or which result in words is expected.", refusal(() -> catalogue.create(form("Ammonia", " "))));
        assertEquals("Every value of a panel needs a short name, like K.", refusal(() -> catalogue.create(form("Gas", null, part("pH", null, null, null, null), part(null, "Oxygen", null, null, null)))));
        assertEquals("The short name k is there twice.", refusal(() -> catalogue.create(form("Gas", null, part("K", null, null, null, null), part("k", null, null, null, null)))));
        assertTrue(refusal(() -> catalogue.create(form("Gas", null, part("pO2, air", null, null, null, null), part("K", null, null, null, null)))).startsWith("The short name pO2, air cannot be used."));
        assertEquals("The critical limits of Potassium are the wrong way round.", refusal(() -> catalogue.create(form("Gas", null, part(null, "Potassium", null, 6.0, 2.5)))));
        assertEquals("Tests of the kind \"Radiology\" do not go to the laboratory.", refusal(() -> catalogue.create(new LabCatalogue.TestForm("Chest X-ray", "Radiology", null, "Normal", null, true, List.of()))));
        verify(tests, never()).save(any());
    }

    @Test
    void theTimeLimitsKeepTheirOrder() {
        LabLimits saved = catalogue.setLimits(new LabCatalogue.LimitsForm(45, 180, 1440, 10));
        assertEquals(List.of(45, 180, 1440), List.of(saved.of("STAT"), saved.of("URGENT"), saved.of("ROUTINE")));
        verify(activity).log(LabCatalogue.LIMITS, 1L, "Changed", "STAT: 1 h → 45 min; Urgent: 4 h → 3 h; Critical result told: 30 min → 10 min");
        assertTrue(refusal(() -> catalogue.setLimits(new LabCatalogue.LimitsForm(300, 180, 1440, 10))).startsWith("STAT orders cannot have more time"));
        assertTrue(refusal(() -> catalogue.setLimits(new LabCatalogue.LimitsForm(45, 180, 1440, null))).startsWith("The time for critical results must be"));
    }

    @Test
    @SuppressWarnings("unchecked")
    void theFirstCatalogueFollowsItsOwnRules() {
        when(tests.count()).thenReturn(0L);
        when(tests.saveAll(any())).thenAnswer(call -> List.copyOf((Collection<LabTest>) call.getArgument(0)));
        assertEquals(65, catalogue.fillWhenEmpty());
        ArgumentCaptor<List<LabTest>> all = ArgumentCaptor.forClass(List.class);
        verify(tests).saveAll(all.capture());
        when(tests.findAllByOrderByIdAsc()).thenReturn(List.of());
        for (LabTest t : all.getValue()) {
            LabTest again = catalogue.create(new LabCatalogue.TestForm(t.getName(), t.getKind(), t.getSampleType(), t.getExpected(), t.getLimitMinutes(), true, t.getParts()));
            assertEquals(t.getParts(), again.getParts(), t.getName());
        }
        assertEquals(65, all.getValue().stream().map(LabTest::getName).collect(Collectors.toSet()).size());
        when(tests.count()).thenReturn(65L);
        assertEquals(0, catalogue.fillWhenEmpty(), "A catalogue that is there stays as it is");
    }

    private static LabCatalogue.TestForm form(String name, String expected, LabTestPart... parts) { return new LabCatalogue.TestForm(name, "Renal Function", null, expected, null, true, List.of(parts)); }

    private static LabTestPart part(String part, String name, String normal, Double low, Double high) { return new LabTestPart(part, name, "mmol/L", normal, low, high); }

    private static String refusal(Runnable action) { return assertThrows(ApiException.class, action::run).getMessage(); }
}
