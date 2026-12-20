package com.dag;

public class RootApp {
    public int total() {
        LeftBranch left = new LeftBranch();
        RightBranch right = new RightBranch();
        return left.compute() + right.compute();
    }
}
