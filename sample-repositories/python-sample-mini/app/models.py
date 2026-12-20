class BaseRecord:
    def __init__(self, record_id: str) -> None:
        self.record_id = record_id

    def describe(self) -> str:
        return f"record:{self.record_id}"


class User(BaseRecord):
    def __init__(self, record_id: str, username: str) -> None:
        super().__init__(record_id)
        self.username = username

    def display_name(self) -> str:
        return f"{self.username} ({self.describe()})"
