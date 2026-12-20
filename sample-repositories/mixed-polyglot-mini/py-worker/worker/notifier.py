from worker.task_runner import format_status


def send_alert(message: str) -> str:
    summary = format_status("alert")
    return f"{summary}:{message}"
