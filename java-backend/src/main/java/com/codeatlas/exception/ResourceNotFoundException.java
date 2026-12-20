package com.codeatlas.exception;

import org.springframework.http.HttpStatus;

public class ResourceNotFoundException extends CodeAtlasException {

    public ResourceNotFoundException(String message) {
        super(HttpStatus.NOT_FOUND, "NOT_FOUND", message);
    }
}
