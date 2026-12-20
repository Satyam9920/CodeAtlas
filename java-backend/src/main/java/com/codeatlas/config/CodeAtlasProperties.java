package com.codeatlas.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Strongly typed configuration properties for CodeAtlas backend paths and security limits.
 */
@ConfigurationProperties(prefix = "codeatlas")
public class CodeAtlasProperties {

    private String dbPath = "./data/codeatlas.db";
    private String tempDir = "./tmp/workspaces";
    private String schemaPath = "../shared/graph-schema/graph.v1.schema.json";
    private final Upload upload = new Upload();
    private final PythonService pythonService = new PythonService();
    private final Cors cors = new Cors();

    public String getDbPath() {
        return dbPath;
    }

    public void setDbPath(String dbPath) {
        this.dbPath = dbPath;
    }

    public String getTempDir() {
        return tempDir;
    }

    public void setTempDir(String tempDir) {
        this.tempDir = tempDir;
    }

    public String getSchemaPath() {
        return schemaPath;
    }

    public void setSchemaPath(String schemaPath) {
        this.schemaPath = schemaPath;
    }

    public Upload getUpload() {
        return upload;
    }

    public PythonService getPythonService() {
        return pythonService;
    }

    public Cors getCors() {
        return cors;
    }

    public static class Cors {
        private String allowedOrigins = "http://localhost:5173,http://127.0.0.1:5173";

        public String getAllowedOrigins() {
            return allowedOrigins;
        }

        public void setAllowedOrigins(String allowedOrigins) {
            this.allowedOrigins = allowedOrigins;
        }
    }

    public static class PythonService {
        private String baseUrl = "http://127.0.0.1:8001";
        private int connectTimeoutMs = 5000;
        private int readTimeoutMs = 30000;
        private int healthTimeoutMs = 2000;
        private String internalToken = "";

        public String getBaseUrl() {
            return baseUrl;
        }

        public void setBaseUrl(String baseUrl) {
            this.baseUrl = baseUrl;
        }

        public int getConnectTimeoutMs() {
            return connectTimeoutMs;
        }

        public void setConnectTimeoutMs(int connectTimeoutMs) {
            this.connectTimeoutMs = connectTimeoutMs;
        }

        public int getReadTimeoutMs() {
            return readTimeoutMs;
        }

        public void setReadTimeoutMs(int readTimeoutMs) {
            this.readTimeoutMs = readTimeoutMs;
        }

        public int getHealthTimeoutMs() {
            return healthTimeoutMs;
        }

        public void setHealthTimeoutMs(int healthTimeoutMs) {
            this.healthTimeoutMs = healthTimeoutMs;
        }

        public String getInternalToken() {
            return internalToken;
        }

        public void setInternalToken(String internalToken) {
            this.internalToken = internalToken;
        }
    }

    public static class Upload {
        private long maxUploadSizeMb = 100;
        private long maxUncompressedSizeMb = 250;
        private double maxCompressionRatio = 100.0;
        private int maxZipEntries = 5000;
        private long maxSingleFileSizeKb = 2048;

        public long getMaxUploadSizeMb() {
            return maxUploadSizeMb;
        }

        public void setMaxUploadSizeMb(long maxUploadSizeMb) {
            this.maxUploadSizeMb = maxUploadSizeMb;
        }

        public long getMaxUncompressedSizeMb() {
            return maxUncompressedSizeMb;
        }

        public void setMaxUncompressedSizeMb(long maxUncompressedSizeMb) {
            this.maxUncompressedSizeMb = maxUncompressedSizeMb;
        }

        public double getMaxCompressionRatio() {
            return maxCompressionRatio;
        }

        public void setMaxCompressionRatio(double maxCompressionRatio) {
            this.maxCompressionRatio = maxCompressionRatio;
        }

        public int getMaxZipEntries() {
            return maxZipEntries;
        }

        public void setMaxZipEntries(int maxZipEntries) {
            this.maxZipEntries = maxZipEntries;
        }

        public long getMaxSingleFileSizeKb() {
            return maxSingleFileSizeKb;
        }

        public void setMaxSingleFileSizeKb(long maxSingleFileSizeKb) {
            this.maxSingleFileSizeKb = maxSingleFileSizeKb;
        }

        public long maxUploadBytes() {
            return maxUploadSizeMb * 1024L * 1024L;
        }

        public long maxUncompressedBytes() {
            return maxUncompressedSizeMb * 1024L * 1024L;
        }

        public long maxSingleFileBytes() {
            return maxSingleFileSizeKb * 1024L;
        }
    }
}
