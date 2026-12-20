package com.codeatlas.config;

import jakarta.annotation.PostConstruct;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * Fails fast on Spring Boot production startup if internal service authentication is unconfigured.
 */
@Configuration
@Profile("prod")
public class ProdSecurityConfig {

    private final CodeAtlasProperties properties;

    public ProdSecurityConfig(CodeAtlasProperties properties) {
        this.properties = properties;
    }

    @PostConstruct
    void validateProductionSecurityConfiguration() {
        String token = properties.getPythonService().getInternalToken();
        if (token == null || token.isBlank()) {
            throw new IllegalStateException(
                    "INTERNAL_API_TOKEN (codeatlas.python-service.internal-token) must be configured when the 'prod' profile is active."
            );
        }
    }
}
