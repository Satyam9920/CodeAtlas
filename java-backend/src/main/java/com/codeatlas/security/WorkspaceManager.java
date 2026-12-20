package com.codeatlas.security;

import com.codeatlas.config.CodeAtlasProperties;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Comparator;
import java.util.UUID;
import java.util.stream.Stream;
import org.springframework.stereotype.Component;

/**
 * Manages UUID-isolated temporary extraction workspaces with guaranteed cleanup.
 */
@Component
public class WorkspaceManager {

    private final Path tempRoot;

    public WorkspaceManager(CodeAtlasProperties properties) throws IOException {
        this.tempRoot = Path.of(properties.getTempDir()).toAbsolutePath().normalize();
        Files.createDirectories(this.tempRoot);
    }

    public Path createIsolatedWorkspace() throws IOException {
        Files.createDirectories(tempRoot);
        String folderName = "codeatlas-" + UUID.randomUUID();
        Path workspace = tempRoot.resolve(folderName).normalize();
        if (!workspace.startsWith(tempRoot)) {
            throw new IOException("Invalid temporary workspace path.");
        }
        return Files.createDirectory(workspace);
    }

    public void deleteQuietly(Path workspace) {
        if (workspace == null || !Files.exists(workspace)) {
            return;
        }
        try (Stream<Path> walk = Files.walk(workspace)) {
            walk.sorted(Comparator.reverseOrder()).forEach(path -> {
                try {
                    Files.deleteIfExists(path);
                } catch (IOException ignored) {
                    // Best-effort cleanup
                }
            });
        } catch (IOException ignored) {
            // Best-effort cleanup
        }
    }

    public Path getTempRoot() {
        return tempRoot;
    }
}
