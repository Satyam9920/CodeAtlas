package com.codeatlas.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.codeatlas.config.CodeAtlasProperties;
import com.codeatlas.exception.BadRequestException;
import com.codeatlas.exception.GlobalExceptionHandler;
import com.codeatlas.exception.PayloadTooLargeException;
import com.codeatlas.security.ZipSecurityValidator.ExtractionResult;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.apache.commons.compress.archivers.zip.UnixStat;
import org.apache.commons.compress.archivers.zip.ZipArchiveEntry;
import org.apache.commons.compress.archivers.zip.ZipArchiveOutputStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartFile;

class ZipSecurityValidatorTest {

    @TempDir
    Path tempDir;

    private CodeAtlasProperties properties;
    private WorkspaceManager workspaceManager;
    private ZipSecurityValidator validator;

    @BeforeEach
    void setUp() throws IOException {
        properties = new CodeAtlasProperties();
        properties.setTempDir(tempDir.resolve("workspaces").toString());
        properties.getUpload().setMaxUploadSizeMb(1);
        properties.getUpload().setMaxUncompressedSizeMb(2);
        properties.getUpload().setMaxCompressionRatio(20.0);
        properties.getUpload().setMaxZipEntries(15);
        properties.getUpload().setMaxSingleFileSizeKb(128);

        workspaceManager = new WorkspaceManager(properties);
        validator = new ZipSecurityValidator(properties);
    }

    @Test
    void extractsValidJavaAndPythonSourcesIntoIsolatedWorkspaceAndCleansUp() throws IOException {
        byte[] zip = buildZipBytes(zos -> {
            addEntry(zos, "src/Main.java", "public class Main {}".getBytes(StandardCharsets.UTF_8));
            addEntry(zos, "app/helper.py", "def ping():\n    return 1\n".getBytes(StandardCharsets.UTF_8));
            addEntry(zos, "README.md", "# ignored non-source".getBytes(StandardCharsets.UTF_8));
            addEntry(zos, "target/Generated.java", "class Ignored {}".getBytes(StandardCharsets.UTF_8));
        });

        Path workspace = workspaceManager.createIsolatedWorkspace();
        try {
            MockMultipartFile file = new MockMultipartFile("file", "repo.zip", "application/zip", zip);
            ExtractionResult result = validator.validateAndExtract(file, workspace);
            assertEquals(1, result.javaFiles().size());
            assertEquals(1, result.pythonFiles().size());
            assertTrue(Files.isRegularFile(workspace.resolve("src/Main.java")));
        } finally {
            workspaceManager.deleteQuietly(workspace);
        }
        assertEquals(0, Files.list(workspaceManager.getTempRoot()).count());
    }

    @Test
    void rejectsZipSlipAndPathTraversalEntries() throws IOException {
        byte[] zipSlip = buildZipBytes(zos ->
                addEntry(zos, "../../evil/Pwn.java", "class Pwn {}".getBytes(StandardCharsets.UTF_8)));

        Path workspace = workspaceManager.createIsolatedWorkspace();
        try {
            MockMultipartFile file = new MockMultipartFile("file", "slip.zip", "application/zip", zipSlip);
            BadRequestException ex = assertThrows(
                    BadRequestException.class, () -> validator.validateAndExtract(file, workspace));
            assertEquals("ZIP_SLIP_DETECTED", ex.getErrorCode());
        } finally {
            workspaceManager.deleteQuietly(workspace);
        }
    }

    @Test
    void rejectsSymbolicLinksInsideArchive() throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipArchiveOutputStream zos = new ZipArchiveOutputStream(baos)) {
            ZipArchiveEntry link = new ZipArchiveEntry("src/link.java");
            link.setUnixMode(UnixStat.LINK_FLAG | 0777);
            zos.putArchiveEntry(link);
            zos.write("/etc/passwd".getBytes(StandardCharsets.UTF_8));
            zos.closeArchiveEntry();
        }

        Path workspace = workspaceManager.createIsolatedWorkspace();
        try {
            MockMultipartFile file = new MockMultipartFile(
                    "file", "symlink.zip", "application/zip", baos.toByteArray());
            BadRequestException ex = assertThrows(
                    BadRequestException.class, () -> validator.validateAndExtract(file, workspace));
            assertEquals("UNSAFE_SYMLINK", ex.getErrorCode());
        } finally {
            workspaceManager.deleteQuietly(workspace);
        }
    }

    @Test
    void rejectsExcessiveEntryCounts() throws IOException {
        byte[] manyEntries = buildZipBytes(zos -> {
            for (int i = 0; i < 20; i++) {
                addEntry(zos, "src/File" + i + ".java", ("class F" + i + " {}").getBytes(StandardCharsets.UTF_8));
            }
        });

        Path workspace = workspaceManager.createIsolatedWorkspace();
        try {
            MockMultipartFile file = new MockMultipartFile("file", "many.zip", "application/zip", manyEntries);
            PayloadTooLargeException ex = assertThrows(
                    PayloadTooLargeException.class, () -> validator.validateAndExtract(file, workspace));
            assertEquals("TOO_MANY_ZIP_ENTRIES", ex.getErrorCode());
        } finally {
            workspaceManager.deleteQuietly(workspace);
        }
    }

    @Test
    void rejectsOversizedUploadAndZipBombCompressionRatio() throws IOException {
        // 1. Oversized compressed upload (> 1 MB limit in test config)
        byte[] oversized = new byte[(1024 * 1024) + 1024];
        MockMultipartFile oversizedFile = new MockMultipartFile("file", "big.zip", "application/zip", oversized);
        Path ws1 = workspaceManager.createIsolatedWorkspace();
        try {
            PayloadTooLargeException ex = assertThrows(
                    PayloadTooLargeException.class, () -> validator.validateAndExtract(oversizedFile, ws1));
            assertEquals("UPLOAD_TOO_LARGE", ex.getErrorCode());
        } finally {
            workspaceManager.deleteQuietly(ws1);
        }

        // 2. Highly compressible single file exceeding single-file or compression-ratio cap
        byte[] repetitive = "A".repeat(200 * 1024).getBytes(StandardCharsets.UTF_8);
        byte[] bombZip = buildZipBytes(zos -> addEntry(zos, "src/Bomb.java", repetitive));
        MockMultipartFile bombFile = new MockMultipartFile("file", "bomb.zip", "application/zip", bombZip);
        Path ws2 = workspaceManager.createIsolatedWorkspace();
        try {
            assertThrows(PayloadTooLargeException.class, () -> validator.validateAndExtract(bombFile, ws2));
        } finally {
            workspaceManager.deleteQuietly(ws2);
        }
    }

    @Test
    void rejectsDuplicatePathsMalformedMagicBytesAndBinaryContent() throws IOException {
        // 1. Duplicate entry path
        ByteArrayOutputStream dupOut = new ByteArrayOutputStream();
        try (ZipArchiveOutputStream zos = new ZipArchiveOutputStream(dupOut)) {
            for (int i = 0; i < 2; i++) {
                ZipArchiveEntry e = new ZipArchiveEntry("src/Dup.java");
                zos.putArchiveEntry(e);
                zos.write("class Dup {}".getBytes(StandardCharsets.UTF_8));
                zos.closeArchiveEntry();
            }
        }
        Path ws1 = workspaceManager.createIsolatedWorkspace();
        try {
            MockMultipartFile dupFile = new MockMultipartFile("file", "dup.zip", "application/zip", dupOut.toByteArray());
            BadRequestException ex = assertThrows(
                    BadRequestException.class, () -> validator.validateAndExtract(dupFile, ws1));
            assertEquals("DUPLICATE_ZIP_ENTRY", ex.getErrorCode());
        } finally {
            workspaceManager.deleteQuietly(ws1);
        }

        // 2. Fake .zip extension with non-ZIP magic bytes
        Path ws2 = workspaceManager.createIsolatedWorkspace();
        try {
            MockMultipartFile fakeZip = new MockMultipartFile(
                    "file", "not-a-zip.zip", "application/zip", "NOT_ZIP_HEADER".getBytes(StandardCharsets.UTF_8));
            BadRequestException ex = assertThrows(
                    BadRequestException.class, () -> validator.validateAndExtract(fakeZip, ws2));
            assertEquals("MALFORMED_ZIP", ex.getErrorCode());
        } finally {
            workspaceManager.deleteQuietly(ws2);
        }

        // 3. Binary NUL bytes disguised inside .java file
        byte[] binaryJava = buildZipBytes(zos ->
                addEntry(zos, "src/Fake.java", new byte[]{'c', 'l', 'a', 's', 's', 0, 1, 2}));
        Path ws3 = workspaceManager.createIsolatedWorkspace();
        try {
            MockMultipartFile binFile = new MockMultipartFile("file", "bin.zip", "application/zip", binaryJava);
            BadRequestException ex = assertThrows(
                    BadRequestException.class, () -> validator.validateAndExtract(binFile, ws3));
            assertEquals("BINARY_SOURCE_CONTENT", ex.getErrorCode());
        } finally {
            workspaceManager.deleteQuietly(ws3);
        }
    }

    @Test
    void accepts20Mb50MbAnd95MbZipArchivesAndRejects105MbUnder100MbPolicy() throws IOException {
        CodeAtlasProperties prodDefaults = new CodeAtlasProperties();
        prodDefaults.setTempDir(tempDir.resolve("prod-workspaces").toString());
        assertEquals(100L, prodDefaults.getUpload().getMaxUploadSizeMb());
        assertEquals(250L, prodDefaults.getUpload().getMaxUncompressedSizeMb());

        WorkspaceManager prodWorkspaceManager = new WorkspaceManager(prodDefaults);
        ZipSecurityValidator prodValidator = new ZipSecurityValidator(prodDefaults);

        for (int sizeMb : new int[]{20, 50, 95}) {
            Path zipPath = tempDir.resolve("repo-" + sizeMb + "mb.zip");
            long targetBlobBytes = sizeMb * 1024L * 1024L;
            writeStoredZipWithSources(zipPath, targetBlobBytes);

            long actualSize = Files.size(zipPath);
            assertTrue(actualSize >= targetBlobBytes && actualSize < 100L * 1024L * 1024L,
                    "Expected archive size near " + sizeMb + " MB, got " + actualSize);

            Path workspace = prodWorkspaceManager.createIsolatedWorkspace();
            try {
                MultipartFile multipart = new PathBackedMultipartFile("file", zipPath.getFileName().toString(), zipPath);
                ExtractionResult result = prodValidator.validateAndExtract(multipart, workspace);
                assertEquals(1, result.javaFiles().size());
                assertEquals(1, result.pythonFiles().size());
            } finally {
                prodWorkspaceManager.deleteQuietly(workspace);
            }
            Files.deleteIfExists(zipPath);
        }

        // 105 MB archive exceeds 100 MB compressed limit and must be rejected immediately
        Path wsOver = prodWorkspaceManager.createIsolatedWorkspace();
        try {
            MultipartFile oversized105Mb = new SizedDummyZipMultipartFile("huge-105mb.zip", 105L * 1024L * 1024L);
            PayloadTooLargeException ex = assertThrows(
                    PayloadTooLargeException.class,
                    () -> prodValidator.validateAndExtract(oversized105Mb, wsOver)
            );
            assertEquals("UPLOAD_TOO_LARGE", ex.getErrorCode());
            assertTrue(ex.getMessage().contains("100 MB"));
        } finally {
            prodWorkspaceManager.deleteQuietly(wsOver);
        }

        // Spring multipart layer MaxUploadSizeExceededException maps cleanly to 413 UPLOAD_TOO_LARGE
        GlobalExceptionHandler handler = new GlobalExceptionHandler();
        var response = handler.handleMaxUploadSize(new MaxUploadSizeExceededException(100L * 1024L * 1024L));
        assertEquals(HttpStatus.PAYLOAD_TOO_LARGE, response.getStatusCode());
        assertEquals("UPLOAD_TOO_LARGE", response.getBody().errorCode());
        assertTrue(response.getBody().message().contains("100 MB"));
    }

    private static void writeStoredZipWithSources(Path targetZip, long assetPayloadBytes) throws IOException {
        byte[] chunk = new byte[1024 * 1024];
        for (int i = 0; i < chunk.length; i++) {
            chunk[i] = (byte) ((i * 31 + 17) & 0xFF);
        }
        CRC32 crc = new CRC32();
        long remaining = assetPayloadBytes;
        while (remaining > 0) {
            int len = (int) Math.min(chunk.length, remaining);
            crc.update(chunk, 0, len);
            remaining -= len;
        }

        try (ZipOutputStream zos = new ZipOutputStream(Files.newOutputStream(targetZip))) {
            addEntry(zos, "src/Main.java", "public class Main {}".getBytes(StandardCharsets.UTF_8));
            addEntry(zos, "app/helper.py", "def ping():\n    return 1\n".getBytes(StandardCharsets.UTF_8));

            ZipEntry assetEntry = new ZipEntry("assets/large.bin");
            assetEntry.setMethod(ZipEntry.STORED);
            assetEntry.setSize(assetPayloadBytes);
            assetEntry.setCompressedSize(assetPayloadBytes);
            assetEntry.setCrc(crc.getValue());
            zos.putNextEntry(assetEntry);
            long toWrite = assetPayloadBytes;
            while (toWrite > 0) {
                int len = (int) Math.min(chunk.length, toWrite);
                zos.write(chunk, 0, len);
                toWrite -= len;
            }
            zos.closeEntry();
        }
    }

    private static final class PathBackedMultipartFile implements MultipartFile {
        private final String name;
        private final String originalFilename;
        private final Path path;

        private PathBackedMultipartFile(String name, String originalFilename, Path path) {
            this.name = name;
            this.originalFilename = originalFilename;
            this.path = path;
        }

        @Override public String getName() { return name; }
        @Override public String getOriginalFilename() { return originalFilename; }
        @Override public String getContentType() { return "application/zip"; }
        @Override public boolean isEmpty() { return getSize() == 0; }
        @Override public long getSize() {
            try { return Files.size(path); } catch (IOException ex) { throw new IllegalStateException(ex); }
        }
        @Override public byte[] getBytes() throws IOException { return Files.readAllBytes(path); }
        @Override public InputStream getInputStream() throws IOException { return Files.newInputStream(path); }
        @Override public void transferTo(File dest) throws IOException { Files.copy(path, dest.toPath()); }
    }

    private static final class SizedDummyZipMultipartFile implements MultipartFile {
        private final String originalFilename;
        private final long sizeBytes;

        private SizedDummyZipMultipartFile(String originalFilename, long sizeBytes) {
            this.originalFilename = originalFilename;
            this.sizeBytes = sizeBytes;
        }

        @Override public String getName() { return "file"; }
        @Override public String getOriginalFilename() { return originalFilename; }
        @Override public String getContentType() { return "application/zip"; }
        @Override public boolean isEmpty() { return false; }
        @Override public long getSize() { return sizeBytes; }
        @Override public byte[] getBytes() { return new byte[0]; }
        @Override public InputStream getInputStream() { return InputStream.nullInputStream(); }
        @Override public void transferTo(File dest) { throw new UnsupportedOperationException(); }
    }

    @FunctionalInterface
    private interface ZipPopulator {
        void populate(ZipOutputStream zos) throws IOException;
    }

    private static byte[] buildZipBytes(ZipPopulator populator) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(baos)) {
            populator.populate(zos);
        }
        return baos.toByteArray();
    }

    private static void addEntry(ZipOutputStream zos, String name, byte[] bytes) throws IOException {
        zos.putNextEntry(new ZipEntry(name));
        zos.write(bytes);
        zos.closeEntry();
    }
}
