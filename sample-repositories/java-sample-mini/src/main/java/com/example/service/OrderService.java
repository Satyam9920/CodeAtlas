package com.example.service;

import com.example.billing.BillingService;
import com.example.core.BaseEntity;

public class OrderService extends BaseEntity {
    private final BillingService billingService;

    public OrderService(String id, BillingService billingService) {
        super(id);
        this.billingService = billingService;
    }

    public boolean createOrder(String orderId, double amount) {
        return billingService.charge(orderId, amount);
    }

    public void cancelOrder(String orderId) {
        getId();
    }
}
