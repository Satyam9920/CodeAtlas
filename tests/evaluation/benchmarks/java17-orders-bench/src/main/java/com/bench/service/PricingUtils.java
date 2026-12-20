package com.bench.service;

public class PricingUtils {
    public static long applyDiscount(long cents) {
        return Math.max(0L, cents - 10L);
    }
}
