package com.codeatlas.exception;

import org.springframework.http.HttpStatus;

public class GatewayTimeoutException extends CodeAtlasException {

    public GatewayTimeoutException(String errorCode, String message) {
        super(HttpStatus.GATEWAY_TIMEOUT, errorCode, message);
    }
}
