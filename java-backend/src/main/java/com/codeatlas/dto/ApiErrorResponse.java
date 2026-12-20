package com.codeatlas.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

public record ApiErrorResponse(
        @JsonProperty("error_code") String errorCode,
        @JsonProperty("message") String message,
        @JsonProperty("status") int status,
        @JsonProperty("timestamp") String timestamp
) {
}
