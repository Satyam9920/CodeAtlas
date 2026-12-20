package com.codeatlas.exception;

import org.springframework.http.HttpStatus;

public class PayloadTooLargeException extends CodeAtlasException {

    public PayloadTooLargeException(String errorCode, String message) {
        super(HttpStatus.PAYLOAD_TOO_LARGE, errorCode, message);
    }
}
