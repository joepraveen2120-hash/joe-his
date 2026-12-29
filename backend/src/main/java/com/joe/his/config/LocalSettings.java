package com.joe.his.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.diagnostics.AbstractFailureAnalyzer;
import org.springframework.boot.diagnostics.FailureAnalysis;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.PropertiesPropertySource;
import org.springframework.core.env.StandardEnvironment;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Properties;

/**
 * The secrets of this computer. They come from the environment or from a settings file in the home folder, outside the repository.
 * Missing signing secrets are created there at the first start. The values that were once public in git are refused.
 */
public class LocalSettings implements EnvironmentPostProcessor {

    static final String DB_PASSWORD = "spring.datasource.password";
    private static final String JWT_SECRET = "jwt.secret";
    private static final String WEBHOOK_SECRET = "dicom.webhook.secret";

    /** SHA-256 of the values in the public git history. */
    private static final Map<String, String> PUBLIC = Map.of(
            JWT_SECRET, "46316a58004504ed3cf78e61b485cf13af573c4bbd46d4f77855155018b65594",
            WEBHOOK_SECRET, "9c00131ac0aabaeb6b85526c1fee4e930fdfdd4a3956fc9521401fb31c13616d",
            DB_PASSWORD, "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8");

    private static final int SHORTEST_JWT_SECRET = 32;   // bytes, for HS256

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment env, SpringApplication app) {
        Path file = addFile(env);

        // Everything is checked before anything is created
        for (String key : PUBLIC.keySet()) {
            if (isPublic(key, env.getProperty(key))) {
                throw new Refused(key + " has the old value that is public in git.", key.equals(DB_PASSWORD) ? "Remove SPRING_DATASOURCE_PASSWORD from the environment if it is set there. " + HOW_TO_SET_UP
                        : "Remove it from the environment and from " + file + ". The server then creates a new one.");
            }
        }
        if (isMissing(env, DB_PASSWORD)) throw new Refused("No database password is set.", HOW_TO_SET_UP);
        if (!isMissing(env, JWT_SECRET) && env.getProperty(JWT_SECRET, "").getBytes(StandardCharsets.UTF_8).length < SHORTEST_JWT_SECRET) {
            throw new Refused(JWT_SECRET + " is too short.", "Use at least " + SHORTEST_JWT_SECRET + " characters, or remove it: the server then creates one.");
        }

        for (String key : List.of(JWT_SECRET, WEBHOOK_SECRET)) {
            if (isMissing(env, key)) save(file, key, random());
        }
        addFile(env);
    }

    private static final String HOW_TO_SET_UP = "Start the server once with --setup-database. It asks for the database password and saves it on this computer. "
            + "Or set SPRING_DATASOURCE_PASSWORD.";

    /** Reads the settings file. The environment and the command line come before it, application.properties after it. */
    static Path addFile(ConfigurableEnvironment env) {
        Path file = Path.of(env.getProperty("HIS_SETTINGS_FILE", Path.of(System.getProperty("user.home"), ".joe-his", "settings.properties").toString()));
        Properties values = new Properties();
        if (Files.exists(file)) {
            try (InputStream in = Files.newInputStream(file)) {
                values.load(in);
            } catch (IOException e) {
                throw new UncheckedIOException("Cannot read " + file, e);
            }
        }
        env.getPropertySources().remove("localSettings");
        env.getPropertySources().addAfter(StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME, new PropertiesPropertySource("localSettings", values));
        return file;
    }

    /** Sets one value in the settings file and leaves its other lines as they are. */
    static void save(Path file, String key, String value) {
        try {
            Path folder = file.toAbsolutePath().getParent();
            Files.createDirectories(folder);
            List<String> lines = new ArrayList<>(Files.exists(file) ? Files.readAllLines(file, StandardCharsets.ISO_8859_1)
                    : List.of("# Secrets of Joe HIS on this computer. Do not share this file and do not put it into git."));
            lines.removeIf(line -> line.strip().matches(key.replace(".", "\\.") + "\\s*[=:].*"));

            Properties one = new Properties();
            one.setProperty(key, value);
            var written = new ByteArrayOutputStream();
            one.store(written, null);   // for its escapes
            written.toString(StandardCharsets.ISO_8859_1).lines().filter(line -> !line.startsWith("#")).forEach(lines::add);

            // A temporary file is readable by its owner only. Moving it means that a crash leaves no half-written file.
            Path fresh = Files.createTempFile(folder, "settings", ".tmp");
            Files.write(fresh, lines, StandardCharsets.ISO_8859_1);
            Files.move(fresh, file, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot write " + file, e);
        }
    }

    static boolean isPublic(String key, String value) {
        if (value == null) return false;
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(value.strip().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash).equals(PUBLIC.get(key));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static String random() {
        byte[] bytes = new byte[48];
        new SecureRandom().nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static boolean isMissing(ConfigurableEnvironment env, String key) { return env.getProperty(key, "").isBlank(); }

    static class Refused extends RuntimeException {
        private final String action;

        Refused(String message, String action) {
            super(message);
            this.action = action;
        }
    }

    /** Shows the reason and what to do instead of a stack trace. */
    static class Explainer extends AbstractFailureAnalyzer<Refused> {
        @Override
        protected FailureAnalysis analyze(Throwable rootFailure, Refused cause) {
            return new FailureAnalysis(cause.getMessage(), cause.action, cause);
        }
    }
}
