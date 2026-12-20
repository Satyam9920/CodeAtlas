package com.codeatlas.exception;

import org.springframework.http.HttpStatus;

public class UnprocessableArchiveException extends CodeAtlasException {

    public UnprocessableArchiveException(String errorCode, String message) {
        super(HttpStatus.UNPROCESSABLE_ENTITY, errorCode, message);
    }
}
