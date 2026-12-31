package com.joe.his.security;

import com.joe.his.entity.user.AppUser;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.config.BeanDefinition;
import org.springframework.context.annotation.ClassPathScanningCandidateComponentProvider;
import org.springframework.core.annotation.AnnotatedElementUtils;
import org.springframework.core.type.filter.AnnotationTypeFilter;
import org.springframework.expression.spel.standard.SpelExpressionParser;
import org.springframework.expression.spel.support.StandardEvaluationContext;
import org.springframework.security.access.expression.SecurityExpressionRoot;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.util.ClassUtils;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.lang.reflect.Method;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Every function of the server needs a permission check. A new one without it makes this test fail. */
class PermissionCheckTest {

    /** Open without a login: the login itself, and the message of the PACS, which sends a secret of its own. */
    private static final Set<String> OPEN = Set.of("AuthController.login", "DicomController.dicomArrived");

    /** The permissions of User Management: AREAS and ACTIONS in frontend/src/pages/users/rights.js. */
    private static final List<String> MODULES = List.of("DASHBOARD", "PATIENTS", "APPOINTMENTS", "CHECKIN", "TRIAGE", "OPD", "EMR", "LAB", "RADIOLOGY", "PHARMACY",
            "ADT", "IPD", "NURSING", "OT", "ICU", "EMERGENCY", "BLOODBANK", "BILLING", "INSURANCE", "DISCHARGE", "MRD", "REPORTS", "MASTERS", "USERS", "SETTINGS");
    private static final List<String> ACTIONS = List.of("VIEW", "CREATE", "EDIT", "DELETE");

    private final Map<String, String> rules = rules();

    @Test
    void everyFunctionHasACheck() {
        assertTrue(rules.size() > 300, "Found only " + rules.size() + " functions");
        assertEquals(Set.of(), functionsWith(""), "Add @PreAuthorize to these functions");
    }

    @Test
    void onlyTheLoginAndThePacsMessageAreOpen() {
        assertEquals(OPEN, functionsWith("permitAll()"));
    }

    @Test
    void theRulesWorkAndNamePermissionsThatExist() {
        Set<String> asked = new TreeSet<>();
        PermissionGuard perm = new PermissionGuard(null, null) {
            @Override public boolean has(String... anyOf) { asked.addAll(List.of(anyOf)); return false; }
            @Override public boolean isRole(AppUser.Role... roles) { return true; }
            @Override public boolean signedIn() { return true; }
        };
        var context = new StandardEvaluationContext(new SecurityExpressionRoot(new TestingAuthenticationToken("anybody", null)) { });
        context.setBeanResolver((c, name) -> Map.of("perm", perm).get(name));
        for (String rule : new TreeSet<>(rules.values())) new SpelExpressionParser().parseExpression(rule).getValue(context, Boolean.class);

        asked.removeAll(MODULES.stream().flatMap(m -> ACTIONS.stream().map(a -> m + "_" + a)).toList());
        assertEquals(Set.of(), asked, "User Management does not know these permissions, so nobody but an admin could have them");
    }

    private Set<String> functionsWith(String rule) {
        return rules.entrySet().stream().filter(e -> e.getValue().equals(rule)).map(Map.Entry::getKey).collect(Collectors.toCollection(TreeSet::new));
    }

    /** "Controller.method" and its rule, which is the one of the class when the method has none. */
    private static Map<String, String> rules() {
        var scanner = new ClassPathScanningCandidateComponentProvider(false);
        scanner.addIncludeFilter(new AnnotationTypeFilter(RestController.class));
        Map<String, String> rules = new TreeMap<>();
        for (BeanDefinition found : scanner.findCandidateComponents("com.joe.his")) {
            Class<?> controller = ClassUtils.resolveClassName(String.valueOf(found.getBeanClassName()), null);
            for (Method m : controller.getDeclaredMethods()) {
                if (!AnnotatedElementUtils.hasAnnotation(m, RequestMapping.class)) continue;
                PreAuthorize rule = AnnotatedElementUtils.findMergedAnnotation(m, PreAuthorize.class);
                if (rule == null) rule = AnnotatedElementUtils.findMergedAnnotation(controller, PreAuthorize.class);
                rules.put(controller.getSimpleName() + "." + m.getName(), rule == null ? "" : rule.value());
            }
        }
        return rules;
    }
}
