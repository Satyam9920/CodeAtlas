package com.example.billing;

import com.example.service.OrderService;

public class BillingService {
    private OrderService orderService;

    public void setOrderService(OrderService orderService) {
        this.orderService = orderService;
    }

    public boolean charge(String orderId, double amount) {
        if (amount <= 0) {
            notifyFailure(orderId);
            return false;
        }
        return true;
    }

    public void notifyFailure(String orderId) {
        orderService.cancelOrder(orderId);
    }
}
