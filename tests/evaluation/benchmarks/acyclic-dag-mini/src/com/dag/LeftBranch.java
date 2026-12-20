package com.dag;

public class LeftBranch {
    public int compute() {
        SharedLeaf leaf = new SharedLeaf();
        return leaf.value() + 1;
    }
}
