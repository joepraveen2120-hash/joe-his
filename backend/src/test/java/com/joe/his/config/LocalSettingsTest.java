package com.joe.his.config;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** The refusal of the old public values is not tested here: a test would have to contain them. */
class LocalSettingsTest {

    @TempDir Path folder;
    private Path file;

    @BeforeEach
    void place() { file = folder.resolve("new folder/settings.properties"); }

    @Test
    void createsTheSecretsOnceAndKeepsThem() {
        LocalSettings.save(file, "spring.datasource.password", "own-password");
        var first = start(Map.of());
        assertTrue(first.getRequiredProperty("jwt.secret").length() >= 43);
        assertNotEquals(first.getProperty("jwt.secret"), first.getProperty("dicom.webhook.secret"));

        var second = start(Map.of());
        assertEquals(first.getProperty("jwt.secret"), second.getProperty("jwt.secret"));
        assertEquals("own-password", second.getProperty("spring.datasource.password"));
    }

    @Test
    void aGivenSecretIsUsedAndNotWritten() throws IOException {
        String own = "x".repeat(40);
        var env = start(Map.of("spring.datasource.password", "own-password", "jwt.secret", own));
        assertEquals(own, env.getProperty("jwt.secret"));
        assertFalse(Files.readString(file).contains(own));
    }

    @Test
    void refusesToStartWithoutADatabasePasswordOrWithAShortKey() {
        assertThrows(LocalSettings.Refused.class, () -> start(Map.of()));
        assertThrows(LocalSettings.Refused.class, () -> start(Map.of("spring.datasource.password", "own-password", "jwt.secret", "short")));
        assertFalse(Files.exists(file));
    }

    @Test
    void savingReplacesOneLineAndKeepsSpecialCharacters() throws IOException {
        LocalSettings.save(file, "spring.datasource.password", "first");
        LocalSettings.save(file, "server.address", "0.0.0.0");
        LocalSettings.save(file, "spring.datasource.password", " a\\b=c:#ü€ ");
        var env = start(Map.of());
        assertEquals(" a\\b=c:#ü€ ", env.getProperty("spring.datasource.password"));
        assertEquals("0.0.0.0", env.getProperty("server.address"));
        assertEquals(1, Files.readAllLines(file).stream().filter(l -> l.startsWith("spring.datasource.password=")).count());
    }

    private StandardEnvironment start(Map<String, Object> given) {
        // Without the real environment, which may hold secrets of its own
        var env = new StandardEnvironment();
        Map<String, Object> values = new HashMap<>(given);
        values.put("HIS_SETTINGS_FILE", file.toString());
        env.getPropertySources().replace(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                new MapPropertySource(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME, values));
        new LocalSettings().postProcessEnvironment(env, null);
        return env;
    }
}
