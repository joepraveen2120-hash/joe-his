package com.joe.his.config;

import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.support.ResourcePropertySource;

import java.io.BufferedReader;
import java.io.Console;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;

/**
 * --setup-database: asks for the database password and saves it in the settings file of this computer.
 * When it is still the one that is public in git, it is changed to a random one first, if the user agrees.
 */
public final class DatabaseSetup {

    private DatabaseSetup() { }

    /** The exit code: 0 when the server can start now. */
    public static int run() throws IOException {
        var env = new StandardEnvironment();
        env.getPropertySources().addLast(new ResourcePropertySource("classpath:application.properties"));
        Path file = LocalSettings.addFile(env);
        String url = env.getRequiredProperty("spring.datasource.url");
        String user = env.getRequiredProperty("spring.datasource.username");
        var in = new BufferedReader(new InputStreamReader(System.in));

        System.out.println("Joe HIS needs the password of the database user " + user + " (" + url + ").");
        System.out.println("If you never changed it, it is the one that application.properties had before.");
        String password = ask(in, "Database password: ");
        if (password == null || password.isEmpty()) return failed("No password given.");

        try (Connection db = DriverManager.getConnection(url, user, password)) {
            if (LocalSettings.isPublic(LocalSettings.DB_PASSWORD, password)) {
                System.out.println("This password is public in git. The server does not start with it.");
                System.out.println("It can be changed to a new random one, saved in " + file + ".");
                System.out.println("Other programs that use this database user then need the new password too.");
                System.out.print("Change it now? Type yes: ");
                System.out.flush();
                String answer = in.readLine();
                if (answer == null || !answer.strip().equalsIgnoreCase("yes")) return failed("Nothing was changed.");
                password = LocalSettings.random();
                db.setAutoCommit(false);
                try (Statement change = db.createStatement()) {
                    change.execute("ALTER ROLE CURRENT_USER PASSWORD '" + password + "'");   // letters, digits, - and _ only
                }
                // Saved before the commit: the new password is never only in the database
                LocalSettings.save(file, LocalSettings.DB_PASSWORD, password);
                db.commit();
            } else {
                LocalSettings.save(file, LocalSettings.DB_PASSWORD, password);
            }
        } catch (SQLException e) {
            return failed("The database refused: " + e.getMessage());
        }
        System.out.println("Saved in " + file + ". The server can start now.");
        return 0;
    }

    private static String ask(BufferedReader in, String question) throws IOException {
        Console console = System.console();
        if (console != null) {
            char[] typed = console.readPassword(question);
            return typed == null ? null : new String(typed);
        }
        System.out.print(question);
        System.out.flush();
        return in.readLine();
    }

    private static int failed(String why) {
        System.out.println(why);
        return 1;
    }
}
