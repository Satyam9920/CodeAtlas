package com.codeatlas.security;

import com.codeatlas.config.CodeAtlasProperties;
import com.codeatlas.exception.BadRequestException;
import com.codeatlas.exception.PayloadTooLargeException;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import org.apache.commons.compress.archivers.zip.ZipArchiveEntry;
import org.apache.commons.compress.archivers.zip.ZipFile;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

/**
 * Validates and safely extracts uploaded ZIP repositories into isolated temporary workspaces.
 * Uploaded source files are strictly treated as untrusted text data and never executed.
 */
@Component
public class ZipSecurityValidator {

    private static final int UNIX_SYMLINK_TYPE_MASK = 0170000;
    private static final int UNIX_SYMLINK_FLAG = 0120000;
    private static final long RATIO_CHECK_FLOOR_BYTES = 100L * 1024L;
    private static final Pattern DRIVE_PREFIX = Pattern.compile("^[a-zA-Z]:.*");
    private static final Set<String> IGNORED_DIRS = Set.of(
            ".git", "node_modules", "target", "build", "__pycache__", ".venv", "venv", ".gradle", ".idea"
    );

    public record ExtractionResult(
            Path workspaceRoot,
            List<Path> javaFiles,
            List<Path> pythonFiles,
            int totalEntriesInspected
    ) {
    }

    private final CodeAtlasProperties properties;

    public ZipSecurityValidator(CodeAtlasProperties properties) {
        this.properties = properties;
    }

    public ExtractionResult validateAndExtract(MultipartFile file, Path workspaceRoot) throws IOException {
        if (file == null || file.isEmpty()) {
            throw new BadRequestException("EMPTY_UPLOAD", "Uploaded ZIP file is missing or empty.");
        }

        String originalName = file.getOriginalFilename();
        if (originalName == null || !originalName.toLowerCase(Locale.ROOT).endsWith(".zip")) {
            throw new BadRequestException("INVALID_EXTENSION", "Only .zip repository archives are supported.");
        }

        long compressedSize = file.getSize();
        long maxUploadBytes = properties.getUpload().maxUploadBytes();
        if (compressedSize > maxUploadBytes) {
            throw new PayloadTooLargeException(
                    "UPLOAD_TOO_LARGE",
                    "Uploaded archive exceeds maximum allowed size of "
                            + properties.getUpload().getMaxUploadSizeMb() + " MB."
            );
        }

        Path stagedArchive = workspaceRoot.resolve("_upload.zip").normalize();
        try (InputStream in = file.getInputStream()) {
            Files.copy(in, stagedArchive);
        }

        try {
            verifyZipMagicBytes(stagedArchive);
            return inspectAndExtractArchive(stagedArchive, workspaceRoot, compressedSize);
        } finally {
            Files.deleteIfExists(stagedArchive);
        }
    }

    private void verifyZipMagicBytes(Path archivePath) throws IOException {
        byte[] header = new byte[4];
        try (InputStream in = Files.newInputStream(archivePath)) {
            int read = in.readNBytes(header, 0, 4);
            if (read < 4) {
                throw new BadRequestException("MALFORMED_ZIP", "Uploaded file is too small to be a valid ZIP archive.");
            }
        }
        boolean localHeader = header[0] == 0x50 && header[1] == 0x4B && header[2] == 0x03 && header[3] == 0x04;
        boolean emptyArchive = header[0] == 0x50 && header[1] == 0x4B && header[2] == 0x05 && header[3] == 0x06;
        if (emptyArchive) {
            throw new BadRequestException("EMPTY_ARCHIVE", "ZIP archive contains no entries.");
        }
        if (!localHeader) {
            throw new BadRequestException("MALFORMED_ZIP", "Uploaded file does not have a valid ZIP signature.");
        }
    }

    private ExtractionResult inspectAndExtractArchive(
            Path stagedArchive,
            Path workspaceRoot,
            long archiveCompressedBytes
    ) throws IOException {
        Path normalizedRoot = workspaceRoot.toAbsolutePath().normalize();
        int maxEntries = properties.getUpload().getMaxZipEntries();
        long maxUncompressed = properties.getUpload().maxUncompressedBytes();
        long maxSingleFile = properties.getUpload().maxSingleFileBytes();
        double maxRatio = properties.getUpload().getMaxCompressionRatio();

        Set<String> seenPaths = new HashSet<>();
        List<Path> javaFiles = new ArrayList<>();
        List<Path> pythonFiles = new ArrayList<>();
        int entryCount = 0;
        long totalUncompressedBytes = 0;

        try (ZipFile zipFile = ZipFile.builder().setPath(stagedArchive).get()) {
            Enumeration<ZipArchiveEntry> entries = zipFile.getEntries();
            while (entries.hasMoreElements()) {
                ZipArchiveEntry entry = entries.nextElement();
                entryCount++;
                if (entryCount > maxEntries) {
                    throw new PayloadTooLargeException(
                            "TOO_MANY_ZIP_ENTRIES",
                            "ZIP archive exceeds maximum allowed entry count (" + maxEntries + ")."
                    );
                }

                if (isSymlinkEntry(entry)) {
                    throw new BadRequestException(
                            "UNSAFE_SYMLINK",
                            "ZIP archive contains a symbolic link entry, which is prohibited."
                    );
                }

                String rawName = entry.getName();
                String normalizedRelative = validateAndNormalizeEntryPath(rawName, normalizedRoot);

                if (entry.isDirectory()) {
                    continue;
                }

                if (!seenPaths.add(normalizedRelative)) {
                    throw new BadRequestException(
                            "DUPLICATE_ZIP_ENTRY",
                            "ZIP archive contains duplicate entry path: " + normalizedRelative
                    );
                }

                if (isInsideIgnoredDirectory(normalizedRelative)) {
                    continue;
                }

                boolean isJava = normalizedRelative.endsWith(".java");
                boolean isPython = normalizedRelative.endsWith(".py");
                if (!isJava && !isPython) {
                    continue;
                }

                byte[] contentBytes = readBoundedEntryBytes(
                        zipFile, entry, maxSingleFile, maxUncompressed, totalUncompressedBytes);
                totalUncompressedBytes += contentBytes.length;

                checkCompressionRatio(totalUncompressedBytes, archiveCompressedBytes, entry, contentBytes.length, maxRatio);
                validateTextContent(contentBytes, normalizedRelative);

                Path targetFile = normalizedRoot.resolve(normalizedRelative).normalize();
                if (!targetFile.startsWith(normalizedRoot)) {
                    throw new BadRequestException("PATH_TRAVERSAL", "Archive entry escapes extraction workspace.");
                }
                Path parent = targetFile.getParent();
                if (parent != null) {
                    Files.createDirectories(parent);
                }
                Files.write(targetFile, contentBytes);

                if (isJava) {
                    javaFiles.add(targetFile);
                } else {
                    pythonFiles.add(targetFile);
                }
            }
        } catch (BadRequestException | PayloadTooLargeException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new BadRequestException("MALFORMED_ZIP", "Uploaded ZIP archive is corrupted or unreadable.");
        }

        if (javaFiles.isEmpty() && pythonFiles.isEmpty()) {
            throw new BadRequestException(
                    "NO_SUPPORTED_SOURCES",
                    "ZIP archive contains no supported .java or .py source files."
            );
        }

        return new ExtractionResult(normalizedRoot, javaFiles, pythonFiles, entryCount);
    }

    private static boolean isSymlinkEntry(ZipArchiveEntry entry) {
        if (entry.isUnixSymlink()) {
            return true;
        }
        int unixMode = entry.getUnixMode();
        return (unixMode & UNIX_SYMLINK_TYPE_MASK) == UNIX_SYMLINK_FLAG;
    }

    private static String validateAndNormalizeEntryPath(String rawName, Path normalizedRoot) {
        if (rawName == null || rawName.isBlank() || rawName.indexOf('\0') >= 0) {
            throw new BadRequestException("INVALID_ENTRY_NAME", "ZIP archive contains an invalid entry name.");
        }
        String posix = rawName.replace('\\', '/');
        if (posix.startsWith("/") || DRIVE_PREFIX.matcher(posix).matches()) {
            throw new BadRequestException("PATH_TRAVERSAL", "Absolute paths in ZIP archives are prohibited.");
        }
        String[] segments = posix.split("/");
        for (String seg : segments) {
            if ("..".equals(seg)) {
                throw new BadRequestException("ZIP_SLIP_DETECTED", "Path traversal ('..') detected in ZIP archive.");
            }
        }
        Path resolved = normalizedRoot.resolve(posix).normalize();
        if (!resolved.startsWith(normalizedRoot)) {
            throw new BadRequestException("ZIP_SLIP_DETECTED", "Archive entry escapes isolated workspace.");
        }
        String clean = normalizedRoot.relativize(resolved).toString().replace('\\', '/');
        return posix.endsWith("/") && !clean.isEmpty() ? clean + "/" : clean;
    }

    private static byte[] readBoundedEntryBytes(
            ZipFile zipFile,
            ZipArchiveEntry entry,
            long maxSingleFile,
            long maxUncompressed,
            long currentTotal
    ) throws IOException {
        byte[] buffer = new byte[8192];
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        long entryBytes = 0;
        try (InputStream entryStream = zipFile.getInputStream(entry)) {
            int n;
            while ((n = entryStream.read(buffer)) != -1) {
                entryBytes += n;
                if (entryBytes > maxSingleFile) {
                    throw new PayloadTooLargeException(
                            "SOURCE_FILE_TOO_LARGE",
                            "A single source file exceeds maximum allowed size."
                    );
                }
                if (currentTotal + entryBytes > maxUncompressed) {
                    throw new PayloadTooLargeException(
                            "UNCOMPRESSED_SIZE_EXCEEDED",
                            "Extracted archive contents exceed maximum uncompressed size limit."
                    );
                }
                out.write(buffer, 0, n);
            }
        }
        return out.toByteArray();
    }

    private static void checkCompressionRatio(
            long totalUncompressedBytes,
            long archiveCompressedBytes,
            ZipArchiveEntry entry,
            long entryUncompressedBytes,
            double maxRatio
    ) {
        if (totalUncompressedBytes > RATIO_CHECK_FLOOR_BYTES && archiveCompressedBytes > 0) {
            double totalRatio = (double) totalUncompressedBytes / (double) archiveCompressedBytes;
            if (totalRatio > maxRatio) {
                throw new PayloadTooLargeException(
                        "ZIP_BOMB_DETECTED",
                        "Archive exceeds maximum allowed compression ratio."
                );
            }
        }
        long entryCompressed = entry.getCompressedSize();
        if (entryUncompressedBytes > RATIO_CHECK_FLOOR_BYTES && entryCompressed > 0) {
            double entryRatio = (double) entryUncompressedBytes / (double) entryCompressed;
            if (entryRatio > maxRatio) {
                throw new PayloadTooLargeException(
                        "ZIP_BOMB_DETECTED",
                        "Archive entry exceeds maximum allowed compression ratio."
                );
            }
        }
    }

    private static void validateTextContent(byte[] contentBytes, String relativePath) {
        for (byte b : contentBytes) {
            if (b == 0) {
                throw new BadRequestException(
                        "BINARY_SOURCE_CONTENT",
                        "Binary NUL bytes detected inside source file: " + relativePath
                );
            }
        }
        try {
            StandardCharsets.UTF_8
                    .newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(contentBytes));
        } catch (CharacterCodingException ex) {
            throw new BadRequestException(
                    "INVALID_TEXT_ENCODING",
                    "Source file is not valid UTF-8 text: " + relativePath
            );
        }
    }

    private static boolean isInsideIgnoredDirectory(String normalizedRelative) {
        String[] parts = normalizedRelative.split("/");
        for (int i = 0; i < parts.length - 1; i++) {
            if (IGNORED_DIRS.contains(parts[i])) {
                return true;
            }
        }
        return false;
    }
}
