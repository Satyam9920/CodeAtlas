from worker.base_job import BaseJob
from worker.notifier import send_alert


def format_status(job_id: str) -> str:
    return f"status:{job_id}"


class TaskRunner(BaseJob):
    def execute(self) -> str:
        result = self.run()
        send_alert(result)
        return result
