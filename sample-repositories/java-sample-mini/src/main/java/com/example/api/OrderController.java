package com.example.api;

import com.example.service.OrderService;

public class OrderController {
    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    public boolean submitOrder(String orderId, double amount) {
        return orderService.createOrder(orderId, amount);
    }
}
