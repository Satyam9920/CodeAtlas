package com.cycles;

public class StepB {
    public String next() {
        StepC finalStep = new StepC();
        return finalStep.finish();
    }
}
