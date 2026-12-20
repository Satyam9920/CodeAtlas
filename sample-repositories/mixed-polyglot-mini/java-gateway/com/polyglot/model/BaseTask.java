package com.polyglot.model;

public class BaseTask {
    private final String taskId;

    public BaseTask(String taskId) {
        this.taskId = taskId;
    }

    public String getTaskId() {
        return taskId;
    }
}
