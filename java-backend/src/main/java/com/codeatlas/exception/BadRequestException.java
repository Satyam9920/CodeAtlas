package com.codeatlas.exception;

import org.springframework.http.HttpStatus;

public class BadRequestException extends CodeAtlasException {

    public BadRequestException(String errorCode, String message) {
        super(HttpStatus.BAD_REQUEST, errorCode, message);
    }
}
