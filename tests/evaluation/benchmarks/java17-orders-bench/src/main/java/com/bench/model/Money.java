package com.bench.model;

public record Money(long cents) implements Auditable {
    public Money {
        if (cents < 0) {
            cents = 0;
        }
    }

    @Override
    public String auditTag() {
        return "USD-" + cents;
    }
}
