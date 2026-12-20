package com.bench.service;

import static com.bench.service.PricingUtils.applyDiscount;

import com.bench.model.Money;
import com.bench.model.OrderStatus;
import com.bench.model.TagProvider;
import com.bench.service.UnusedHelper;

@TagProvider(group = "checkout")
public class CheckoutService {
    public String submit(long amount) throws Exception {
        Money discounted = new Money(applyDiscount(amount));
        // Deliberate static-analysis boundary: reflection string target is hidden from AST imports/calls
        Class.forName("com.bench.service.LateFeeRule");
        return OrderStatus.PAID.auditTag() + ":" + discounted.auditTag();
    }
}
