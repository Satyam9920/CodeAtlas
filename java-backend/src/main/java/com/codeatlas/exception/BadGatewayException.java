package com.codeatlas.exception;

import org.springframework.http.HttpStatus;

public class BadGatewayException extends CodeAtlasException {

    public BadGatewayException(String errorCode, String message) {
        super(HttpStatus.BAD_GATEWAY, errorCode, message);
    }
}
