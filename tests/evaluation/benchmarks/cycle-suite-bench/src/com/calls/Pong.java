package com.calls;

public class Pong {
    public int pong(int n) {
        if (n <= 0) return 1;
        Ping ping = new Ping();
        return ping.ping(n - 1);
    }
}
