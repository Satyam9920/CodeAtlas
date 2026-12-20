package com.example.core;

public class BaseEntity implements Identifiable {
    private final String id;

    public BaseEntity(String id) {
        this.id = id;
    }

    @Override
    public String getId() {
        return id;
    }
}
