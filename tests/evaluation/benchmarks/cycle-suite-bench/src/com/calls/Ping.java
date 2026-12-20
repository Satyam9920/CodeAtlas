package com.calls;

public class Ping {
    public int ping(int n) {
        if (n <= 0) return 0;
        Pong pong = new Pong();
        return pong.pong(n - 1);
    }
}
