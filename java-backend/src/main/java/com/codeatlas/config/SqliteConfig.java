package com.codeatlas.config;

import jakarta.annotation.PostConstruct;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.Statement;
import javax.sql.DataSource;
import org.springframework.context.annotation.Configuration;

/**
 * Ensures SQLite parent directories exist and configures WAL journal mode on startup.
 */
@Configuration
public class SqliteConfig {

    private final CodeAtlasProperties properties;
    private final DataSource dataSource;

    public SqliteConfig(CodeAtlasProperties properties, DataSource dataSource) {
        this.properties = properties;
        this.dataSource = dataSource;
    }

    @PostConstruct
    public void prepareDatabaseDirectoryAndPragmas() throws IOException {
        Path dbFile = Path.of(properties.getDbPath()).toAbsolutePath().normalize();
        Path parent = dbFile.getParent();
        if (parent != null) {
            Files.createDirectories(parent);
        }
        Path tempRoot = Path.of(properties.getTempDir()).toAbsolutePath().normalize();
        Files.createDirectories(tempRoot);

        try (Connection conn = dataSource.getConnection(); Statement stmt = conn.createStatement()) {
            stmt.execute("PRAGMA foreign_keys = ON;");
            stmt.execute("PRAGMA journal_mode = WAL;");
        } catch (Exception ignored) {
            // DataSource connection-init-sql enforces foreign keys per connection
        }
    }
}
