package com.cycles;

public class StepA {
    public String run() {
        StepB nextStep = new StepB();
        return nextStep.next();
    }
}
