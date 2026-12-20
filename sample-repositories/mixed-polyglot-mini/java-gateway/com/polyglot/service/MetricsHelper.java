package com.polyglot.service;

public class MetricsHelper {
    private TaskRouter taskRouter;

    public void attachRouter(TaskRouter taskRouter) {
        this.taskRouter = taskRouter;
    }

    public String recordDispatch(String taskId) {
        if (taskRouter != null) {
            return taskRouter.formatHealth();
        }
        return "recorded:" + taskId;
    }
}
