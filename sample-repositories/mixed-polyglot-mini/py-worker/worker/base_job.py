class BaseJob:
    def __init__(self, job_id: str) -> None:
        self.job_id = job_id

    def run(self) -> str:
        return f"running:{self.job_id}"
