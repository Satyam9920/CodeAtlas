package com.polyglot.service;

import com.polyglot.model.BaseTask;

public class TaskRouter extends BaseTask {
    private final MetricsHelper metricsHelper;

    public TaskRouter(String taskId, MetricsHelper metricsHelper) {
        super(taskId);
        this.metricsHelper = metricsHelper;
    }

    public String routeTask(String payload) {
        metricsHelper.recordDispatch(getTaskId());
        return "routed:" + payload;
    }

    public String formatHealth() {
        return "ok:" + getTaskId();
    }
}
