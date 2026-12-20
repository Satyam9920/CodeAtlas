package com.bench.model;

public enum OrderStatus implements Auditable {
    NEW,
    PAID;

    @Override
    public String auditTag() {
        return name();
    }
}
