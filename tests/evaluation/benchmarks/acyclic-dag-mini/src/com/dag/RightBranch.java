package com.dag;

public class RightBranch {
    public int compute() {
        SharedLeaf leaf = new SharedLeaf();
        return leaf.value() + 2;
    }
}
